import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

export type Email = { subject: string; text: string; html: string; unsubscribeUrl: string };

export interface EmailSender {
  send(to: string, email: Email): Promise<void>;
}

const utf8 = (Data: string) => ({ Data, Charset: 'UTF-8' });

export class SesEmailSender implements EmailSender {
  constructor(private readonly from: string, private readonly client = new SESv2Client({})) {}

  async send(to: string, email: Email): Promise<void> {
    await this.client.send(new SendEmailCommand({
      FromEmailAddress: this.from,
      Destination: { ToAddresses: [to] },
      Content: {
        Simple: {
          Subject: utf8(email.subject),
          Body: { Text: utf8(email.text), Html: utf8(email.html) },
          Headers: [{ Name: 'List-Unsubscribe', Value: `<${email.unsubscribeUrl}>` }],
        },
      },
    }));
  }
}
