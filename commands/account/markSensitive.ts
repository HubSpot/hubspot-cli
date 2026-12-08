import { Argv, ArgumentsCamelCase } from 'yargs';
import { commands } from '../../lang/en.js';
import { uiLogger } from '../../lib/ui/logger.js';
import {
  CommonArgs,
  ConfigArgs,
  YargsCommandModule,
} from '../../types/Yargs.js';
import { makeWrappedYargsHandler } from '../../lib/yargs/makeWrappedYargsHandler.js';
import { makeYargsBuilder } from '../../lib/yargsUtils.js';
import { logError } from '../../lib/errorHandlers/index.js';
import { EXIT_CODES } from '../../lib/enums/exitCodes.js';
import { warnIfLinkedDirectory } from '../../lib/link/warnIfLinkedDirectory.js';
import {
  resolveAccountToUpdate,
  setAccountSensitive,
} from '../../lib/sensitiveAccount.js';

const command = 'mark-sensitive [account]';
const describe = commands.account.subcommands.markSensitive.describe;
const verboseDescribe =
  commands.account.subcommands.markSensitive.verboseDescribe;

export type AccountMarkSensitiveArgs = CommonArgs &
  ConfigArgs & {
    account?: string;
  };

async function handler(
  args: ArgumentsCamelCase<AccountMarkSensitiveArgs>
): Promise<void> {
  const { account: accountArg, exit } = args;

  warnIfLinkedDirectory(args._);

  const account = await resolveAccountToUpdate({
    accountArg,
    selectPrompt:
      commands.account.subcommands.markSensitive.prompts.selectAccount,
    commandName: 'mark-sensitive',
  });

  if (account.sensitive) {
    uiLogger.log(
      commands.account.subcommands.markSensitive.logs.alreadySensitive(
        account.accountId
      )
    );
    return;
  }

  try {
    setAccountSensitive(account, true);
  } catch (error) {
    logError(error);
    return exit(EXIT_CODES.ERROR);
  }

  uiLogger.success(
    commands.account.subcommands.markSensitive.success.marked(account.accountId)
  );
}

function accountMarkSensitiveBuilder(
  yargs: Argv
): Argv<AccountMarkSensitiveArgs> {
  yargs.positional('account', {
    describe:
      commands.account.subcommands.markSensitive.options.account.describe,
    type: 'string',
  });

  yargs.example([
    [
      '$0 accounts mark-sensitive',
      commands.account.subcommands.markSensitive.examples.default,
    ],
    [
      '$0 accounts mark-sensitive MyAccount',
      commands.account.subcommands.markSensitive.examples.byName,
    ],
  ]);

  return yargs as Argv<AccountMarkSensitiveArgs>;
}

const builder = makeYargsBuilder<AccountMarkSensitiveArgs>(
  accountMarkSensitiveBuilder,
  command,
  verboseDescribe,
  {
    useGlobalOptions: true,
    useConfigOptions: true,
  }
);

const accountMarkSensitiveCommand: YargsCommandModule<
  unknown,
  AccountMarkSensitiveArgs
> = {
  command,
  describe,
  handler: makeWrappedYargsHandler('account-mark-sensitive', handler),
  builder,
};

export default accountMarkSensitiveCommand;
