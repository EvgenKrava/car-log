import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult, ToolAnnotations } from '@modelcontextprotocol/sdk/types.js';
import { z, type ZodRawShape } from 'zod';
import {
  CarSchema, CompleteReminderSchema, CreateCarSchema, CreateEventSchema, EVENT_CATEGORIES,
  EventCategorySchema, EventSchema, FuelTypeSchema, ReminderSchema,
  type Car, type Event, type Reminder,
} from '@carlog/contracts';
import { SEARCH_MAX_LIMIT, reminderStatus, searchEvents, sumSpend } from '@carlog/domain';
import type { ApiResult } from '../errors';
import type { ApiEvent } from '../router';
import { scopeFor, type McpConfig } from './config';
import { challenge } from './metadata';
import type { ScopeName } from './scopes';
import type { McpUser } from './token-verifier';

export type ToolDeps = {
  cfg: McpConfig;
  user: McpUser;
  /** The REST router. Tools go through it, so access, plan limits and validation are the app's own. */
  call: (event: ApiEvent) => Promise<ApiResult>;
  today: () => string;
};

// A refusal the model should read and act on, as opposed to a bug.
class ToolError extends Error {}

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected YYYY-MM-DD');
const carId = z.string().uuid().describe('The car id from list_cars.');
const category = EventCategorySchema.describe('Maintenance category. Use "other" when none fits.');
const mileage = z.number().int().min(0);

const part = z.object({
  name: z.string().min(1).max(80).describe('Part or fluid, e.g. "Oil filter".'),
  brand: z.string().max(60).optional(),
  partNumber: z.string().max(60).optional(),
  quantity: z.number().int().min(1),
  notes: z.string().max(500).optional(),
});
const works = z.array(z.object({
  description: z.string().min(1).max(200).describe('The work done, e.g. "Oil change".'),
  parts: z.array(part).max(30).optional(),
})).max(30);

const carFields = {
  make: z.string().min(1).max(60),
  model: z.string().min(1).max(60),
  year: z.number().int().min(1900),
  mileage: mileage.describe('Current odometer reading in km.'),
  fuelType: FuelTypeSchema,
  engineVolume: z.number().positive().max(20).optional().describe('Engine displacement in liters, e.g. 1.6.'),
  nickname: z.string().max(60).optional(),
  vin: z.string().max(17).optional(),
  licensePlate: z.string().max(15).optional(),
};
const recordFields = {
  date: DATE.describe('When the service happened, YYYY-MM-DD.'),
  mileage: mileage.describe('Odometer reading in km at the time of service.'),
  cost: z.number().min(0).describe('Total cost. Use 0 when the user does not know it.'),
  currency: z.string().min(1).max(8).optional().describe('Currency code. UAH when omitted.'),
  category,
  title: z.string().max(120).optional(),
  notes: z.string().max(2000).optional(),
  works: works.optional().describe('One entry per work done, with the parts used.'),
};

const carOut = z.object({
  id: z.string(), name: z.string(), make: z.string(), model: z.string(), year: z.number(),
  mileageKm: z.number(), fuelType: z.string(), engineVolume: z.number().optional(),
  vin: z.string().optional(), licensePlate: z.string().optional(), url: z.string(),
});
const recordOut = z.object({
  id: z.string(), date: z.string(), mileageKm: z.number(), cost: z.number(), currency: z.string(),
  category: z.string(), title: z.string().optional(), notes: z.string().optional(),
  works: z.array(z.object({
    description: z.string(),
    parts: z.array(z.object({
      name: z.string(), brand: z.string().optional(), partNumber: z.string().optional(),
      quantity: z.number(), notes: z.string().optional(),
    })),
  })),
});
const reminderOut = z.object({
  id: z.string(), title: z.string(), category: z.string(), status: z.enum(['overdue', 'due_soon', 'ok']),
  dueDate: z.string().optional(), dueMileageKm: z.number().optional(),
  repeatMonths: z.number().optional(), repeatKm: z.number().optional(), notes: z.string().optional(),
});
const total = z.object({ currency: z.string(), total: z.number() });

// Owner id and timestamps stay here: ChatGPT gets only what an answer can use.
const toRecord = (e: Event): z.infer<typeof recordOut> => ({
  id: e.id, date: e.date, mileageKm: e.mileage, cost: e.cost, currency: e.currency,
  category: e.category, title: e.title, notes: e.notes,
  works: e.works.map((w) => ({
    description: w.description,
    parts: w.parts.map(({ name, brand, partNumber, quantity, notes }) => ({ name, brand, partNumber, quantity, notes })),
  })),
});
const toReminder = (r: Reminder, carMileage: number, today: string): z.infer<typeof reminderOut> => ({
  id: r.id, title: r.title, category: r.category, status: reminderStatus(r, carMileage, today),
  dueDate: r.dueDate, dueMileageKm: r.dueMileage, repeatMonths: r.repeatMonths, repeatKm: r.repeatKm, notes: r.notes,
});

const defined = <T extends Record<string, unknown>>(o: T): Partial<T> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

const errorBody = z.object({
  error: z.string().optional(), message: z.string().optional(), kind: z.string().optional(),
  limit: z.number().optional(), upgradeUrl: z.string().optional(),
  issues: z.array(z.object({ path: z.array(z.union([z.string(), z.number()])), message: z.string() })).optional(),
});

function explain(res: ApiResult): string {
  const parsed = errorBody.safeParse(JSON.parse(res.body));
  const e = parsed.success ? parsed.data : {};
  if (res.statusCode === 403) return 'This Only Tools account has no access to CarLog.';
  if (res.statusCode === 402) return `The free plan allows ${e.limit} cars. More are available with Only Tools Plus: ${e.upgradeUrl}`;
  if (e.issues) return `Invalid input: ${e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}`;
  return e.message ?? 'CarLog refused the request.';
}

const READ: ToolAnnotations = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false };
const ADD: ToolAnnotations = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
// CarLog keeps no previous version of a record, so an overwrite cannot be undone.
const CHANGE: ToolAnnotations = { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false };
// Completing twice moves a repeating reminder twice, or fails once a one-off one is gone.
const COMPLETE: ToolAnnotations = { ...CHANGE, idempotentHint: false };

export function createMcpServer(deps: ToolDeps): McpServer {
  const { cfg, user } = deps;
  const server = new McpServer(
    { name: 'carlog', title: 'CarLog', version: '1.0.0' },
    {
      instructions:
        'CarLog is the user\'s car service book. Call list_cars first to get car ids. Distances are in km. '
        + 'Never invent a date, mileage, cost or part number: ask the user. Costs in different currencies are never added together.',
    },
  );

  async function api<S extends z.ZodTypeAny>(schema: S, method: string, path: string, pathParams: Record<string, string>, body?: unknown): Promise<z.infer<S>> {
    const res = await deps.call({
      method, path, pathParams, queryParams: {}, body: body ?? null,
      ownerId: user.ownerId, username: user.username, groups: user.groups,
    });
    if (res.statusCode >= 500) throw new Error(`CarLog API ${method} answered ${res.statusCode}`);
    if (res.statusCode >= 400) throw new ToolError(explain(res));
    return schema.parse(res.body === 'null' ? null : JSON.parse(res.body));
  }

  const listCars = (): Promise<Car[]> => api(z.array(CarSchema), 'GET', '/cars', {});
  const getCar = (id: string): Promise<Car> => api(CarSchema, 'GET', `/cars/${id}`, { id });
  const listEvents = (id: string): Promise<Event[]> => api(z.array(EventSchema), 'GET', `/cars/${id}/events`, { id });

  const toCar = (c: Car): z.infer<typeof carOut> => ({
    id: c.id, name: c.nickname ?? `${c.make} ${c.model}`, make: c.make, model: c.model, year: c.year,
    mileageKm: c.mileage, fuelType: c.fuelType, engineVolume: c.engineVolume, vin: c.vin,
    licensePlate: c.licensePlate, url: `${cfg.origin}/cars/${c.id}`,
  });

  // Registers a tool with its scope check and error handling, so no handler can forget them.
  function tool<I extends ZodRawShape, O extends ZodRawShape>(
    name: string,
    scope: ScopeName,
    def: { title: string; description: string; input: I; output: O; annotations: ToolAnnotations },
    run: (input: z.infer<z.ZodObject<I>>) => Promise<z.infer<z.ZodObject<O>>>,
  ): void {
    const inputSchema = z.object(def.input);
    const needed = scopeFor(cfg, scope);
    const handle = async (raw: unknown): Promise<CallToolResult> => {
      if (!user.scopes.has(scope)) {
        return {
          isError: true,
          content: [{ type: 'text', text: 'Reconnect CarLog to allow this action.' }],
          _meta: { 'mcp/www_authenticate': [challenge(cfg, 'insufficient_scope', 'Reconnect CarLog to allow this action', needed)] },
        };
      }
      try {
        const out = await run(inputSchema.parse(raw));
        return { structuredContent: out, content: [{ type: 'text', text: JSON.stringify(out) }] };
      } catch (err) {
        if (err instanceof ToolError) return { isError: true, content: [{ type: 'text', text: err.message }] };
        console.error('mcp tool failed', name, err);
        return { isError: true, content: [{ type: 'text', text: 'CarLog could not do this right now. Nothing is confirmed as saved; check before trying again.' }] };
      }
    };
    server.registerTool(name, {
      title: def.title,
      description: def.description,
      inputSchema: inputSchema as z.ZodTypeAny,
      outputSchema: z.object(def.output) as z.ZodTypeAny,
      annotations: { title: def.title, ...def.annotations },
      _meta: { securitySchemes: [{ type: 'oauth2', scopes: [needed] }] },
    }, handle);
  }

  tool('list_cars', 'read', {
    title: 'List cars',
    description: 'List the cars in the user\'s CarLog garage with ids, current mileage and details. Use it first: other tools need a car id.',
    input: {}, output: { cars: z.array(carOut) }, annotations: READ,
  }, async () => ({ cars: (await listCars()).map(toCar) }));

  tool('get_service_history', 'read', {
    title: 'Get service history',
    description:
      'Search the full service history of one car, newest first. Use it for questions such as when the oil was last changed '
      + 'or which brake pads were fitted. `matched` counts every record that fits, even when `records` is cut to the limit.',
    input: {
      carId, category: category.optional(),
      from: DATE.optional().describe('Only records on or after this date, YYYY-MM-DD.'),
      to: DATE.optional().describe('Only records on or before this date, YYYY-MM-DD.'),
      text: z.string().max(100).optional().describe('Text to find in titles, notes, works and parts. Use the language the user keeps records in.'),
      limit: z.number().int().min(1).max(SEARCH_MAX_LIMIT).optional().describe('How many records to return, 20 by default.'),
    },
    output: { matched: z.number(), records: z.array(recordOut) }, annotations: READ,
  }, async ({ carId: id, limit, ...filters }) => {
    const events = await listEvents(id);
    // The filters without a limit give the honest total; searchEvents itself caps the page.
    const { count } = sumSpend(events.filter((e) => searchEvents([e], filters).length > 0), {});
    return { matched: count, records: searchEvents(events, { ...filters, limit }).map(toRecord) };
  });

  tool('get_spending', 'read', {
    title: 'Get spending',
    description: 'Total what the user spent on one car, overall and by category, optionally within dates. Use it for any "how much did I spend" question instead of adding records up.',
    input: {
      carId,
      from: DATE.optional().describe('First date to count, YYYY-MM-DD.'),
      to: DATE.optional().describe('Last date to count, YYYY-MM-DD.'),
    },
    output: {
      records: z.number(), totals: z.array(total),
      byCategory: z.array(z.object({ category: z.string(), records: z.number(), totals: z.array(total) })),
    },
    annotations: READ,
  }, async ({ carId: id, from, to }) => {
    const events = await listEvents(id);
    const all = sumSpend(events, { from, to });
    const byCategory = EVENT_CATEGORIES
      .map((c) => ({ category: c, ...sumSpend(events, { category: c, from, to }) }))
      .filter((c) => c.count > 0)
      .map(({ category: c, count, totals }) => ({ category: c, records: count, totals }));
    return { records: all.count, totals: all.totals, byCategory };
  });

  tool('list_reminders', 'read', {
    title: 'List reminders',
    description: 'List the maintenance reminders of one car and whether each is overdue, due soon (within 30 days or 1000 km) or ok.',
    input: { carId }, output: { mileageKm: z.number(), reminders: z.array(reminderOut) }, annotations: READ,
  }, async ({ carId: id }) => {
    const [car, reminders] = await Promise.all([
      getCar(id), api(z.array(ReminderSchema), 'GET', `/cars/${id}/reminders`, { id }),
    ]);
    return { mileageKm: car.mileage, reminders: reminders.map((r) => toReminder(r, car.mileage, deps.today())) };
  });

  tool('add_car', 'write', {
    title: 'Add a car',
    description: 'Add a car to the garage. Use it only when the user asks to add one and has given make, model, year, mileage and fuel type.',
    input: carFields, output: { car: carOut }, annotations: ADD,
  }, async (input) => ({ car: toCar(await api(CarSchema, 'POST', '/cars', {}, CreateCarSchema.parse(input))) }));

  tool('update_car', 'write', {
    title: 'Update a car',
    description: 'Change details of one car, most often the current mileage. Pass only the fields to change; the rest stay as they are.',
    input: { carId, ...z.object(carFields).partial().shape }, output: { car: carOut }, annotations: CHANGE,
  }, async ({ carId: id, ...changes }) => {
    const current = await getCar(id);
    return { car: toCar(await api(CarSchema, 'PUT', `/cars/${id}`, { id }, { ...current, ...defined(changes) })) };
  });

  tool('add_service_record', 'write', {
    title: 'Add a service record',
    description: 'Save completed maintenance, a repair or a purchase to one car\'s history. Date, mileage and category must come from the user. A higher mileage also updates the car.',
    input: { carId, ...recordFields }, output: { record: recordOut }, annotations: ADD,
  }, async ({ carId: id, ...input }) => ({
    record: toRecord(await api(EventSchema, 'POST', `/cars/${id}/events`, { id }, input)),
  }));

  tool('update_service_record', 'write', {
    title: 'Correct a service record',
    description: 'Correct a saved service record. Pass only the fields to change. `works` replaces the whole list, so include every work to keep.',
    input: {
      carId, recordId: z.string().uuid().describe('The record id from get_service_history.'),
      ...z.object(recordFields).partial().shape,
    },
    output: { record: recordOut }, annotations: CHANGE,
  }, async ({ carId: id, recordId: eventId, ...changes }) => {
    const path = `/cars/${id}/events/${eventId}`;
    const current = await api(EventSchema, 'GET', path, { id, eventId });
    const body = CreateEventSchema.parse({ ...current, ...defined(changes) });
    return { record: toRecord(await api(EventSchema, 'PUT', path, { id, eventId }, body)) };
  });

  tool('add_reminder', 'write', {
    title: 'Add a reminder',
    description: 'Create a maintenance reminder for one car, due on a date, at a mileage, or whichever comes first. Do not guess the due point: ask if it is not clear.',
    input: {
      carId, title: z.string().min(1).max(120).describe('Short label, e.g. "Engine oil and filter".'), category,
      dueDate: DATE.optional().describe('Due date, YYYY-MM-DD. Give this, dueMileage or both.'),
      dueMileage: mileage.optional().describe('Due odometer reading in km. Give this, dueDate or both.'),
      repeatMonths: z.number().int().min(1).max(120).optional().describe('Repeat every N months. Needs dueDate.'),
      repeatKm: z.number().int().min(100).optional().describe('Repeat every N km. Needs dueMileage.'),
      notes: z.string().max(500).optional(),
    },
    output: { reminder: reminderOut }, annotations: ADD,
  }, async ({ carId: id, ...input }) => {
    const car = await getCar(id);
    const reminder = await api(ReminderSchema, 'POST', `/cars/${id}/reminders`, { id }, input);
    return { reminder: toReminder(reminder, car.mileage, deps.today()) };
  });

  tool('complete_reminder', 'write', {
    title: 'Complete a reminder',
    description:
      'Mark a reminder as done. A repeating one moves to its next due point, a one-off one is removed. '
      + 'This does not save the work to the history: use add_service_record for that.',
    input: {
      carId, reminderId: z.string().uuid().describe('The reminder id from list_reminders.'),
      date: DATE.describe('When it was done, YYYY-MM-DD.'), mileage: mileage.describe('Odometer reading in km when it was done.'),
    },
    output: { next: reminderOut.nullable().describe('The next occurrence, or null when the reminder is finished.') },
    annotations: COMPLETE,
  }, async ({ carId: id, reminderId, ...input }) => {
    const next = await api(ReminderSchema.nullable(), 'POST', `/cars/${id}/reminders/${reminderId}/complete`,
      { id, reminderId }, CompleteReminderSchema.parse(input));
    if (!next) return { next: null };
    const car = await getCar(id);
    return { next: toReminder(next, car.mileage, deps.today()) };
  });

  return server;
}
