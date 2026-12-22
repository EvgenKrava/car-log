import {
  CognitoIdentityProviderClient, AdminGetUserCommand, AdminRemoveUserFromGroupCommand,
} from '@aws-sdk/client-cognito-identity-provider';
import type { IdentityDeleter } from '@carlog/domain';
import { ACCESS_GROUP, ADMIN_GROUP } from './admin-guard';
import type { EmailLookup } from './legacy-claim';

// The pool is the shared Only Tools pool, so CarLog never disables or deletes an account
// (that would lock the person out of every app). Deleting a CarLog user removes both CarLog
// roles after their data is purged; roles are granted in the Only Tools admin.
export class CognitoIdentity implements IdentityDeleter, EmailLookup {
  constructor(private readonly client: CognitoIdentityProviderClient, private readonly userPoolId: string) {}

  async deleteUser(username: string): Promise<void> {
    await this.removeFromGroup(username, ADMIN_GROUP);
    await this.removeFromGroup(username, ACCESS_GROUP);
  }

  async verifiedEmail(username: string): Promise<string | null> {
    const res = await this.client.send(new AdminGetUserCommand({ UserPoolId: this.userPoolId, Username: username }));
    const get = (n: string) => res.UserAttributes?.find((a) => a.Name === n)?.Value;
    return get('email_verified') === 'true' ? get('email') ?? null : null;
  }

  private async removeFromGroup(username: string, group: string): Promise<void> {
    await this.client.send(new AdminRemoveUserFromGroupCommand({ UserPoolId: this.userPoolId, Username: username, GroupName: group }));
  }
}
