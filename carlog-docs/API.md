# REST API

## Cars

GET /cars
POST /cars
PUT /cars/{id}
DELETE /cars/{id}

## Shared car page (public, no sign-in)

PUT /cars/{id}/sharing        # { shared, settings?: { vin, licensePlate, costs, notes, lang } }; details are off by default
GET /public/cars/{carId}      # what a buyer sees: car, summary, works; never the owner, nickname, receipts or reminders
GET /s/{carId}                # via CloudFront: app.html plus link-preview (Open Graph) tags

## Events

GET /cars/{id}/events
POST /cars/{id}/events
GET /events/{id}
PUT /events/{id}
DELETE /events/{id}

## Reminders

GET /cars/{id}/reminders
POST /cars/{id}/reminders
PUT /cars/{id}/reminders/{reminderId}
DELETE /cars/{id}/reminders/{reminderId}
POST /cars/{id}/reminders/{reminderId}/complete

## Import

POST /import/car        # recreate a car (with events + reminders) from a CarLog export file

## Push

POST   /push/subscription    # register this device for notifications
DELETE /push/subscription    # unregister

## Attachments

POST /attachments/presign

## AI Chat (per car; agentic)

GET  /cars/{id}/chat/sessions
POST /cars/{id}/chat/sessions
GET  /cars/{id}/chat/sessions/{sid}
PUT  /cars/{id}/chat/sessions/{sid}
DELETE /cars/{id}/chat/sessions/{sid}
POST /cars/{id}/chat/sessions/{sid}/messages  # 202 {run, session}: the answer is written in the background
GET  /cars/{id}/chat/sessions/{sid}/run       # {run}: the answer so far (polled while the page is open)
POST /cars/{id}/chat/sessions/{sid}/run/stop
POST /cars/{id}/chat/sessions/{sid}/run/retry # a failed answer, once more
POST /cars/{id}/chat/sessions/{sid}/actions/{aid}/confirm   # perform a proposed delete
POST /cars/{id}/chat/sessions/{sid}/actions/{aid}/decline   # dismiss a proposed delete
POST /cars/{id}/chat/attachments/presign
POST /cars/{id}/chat/transcribe               # voice clip (16kHz WAV) -> text via Amazon Transcribe

## Admin: AI settings (admin group only)

GET  /admin/ai-settings        # provider, model, key hint (last 4 chars) — never the key
PUT  /admin/ai-settings        # { provider, model, anthropicApiKey?: string | null } — omit = keep, null = remove
POST /admin/ai-settings/test   # one tiny request with { provider, model, anthropicApiKey? }
