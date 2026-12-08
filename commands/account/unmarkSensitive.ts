import { Argv, ArgumentsCamelCase } from 'yargs';
import { commands, lib } from '../../lang/en.js';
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
  confirmSensitiveAccountOperation,
  resolveAccountToUpdate,
  setAccountSensitive,
} from '../../lib/sensitiveAccount.js';

const command = 'unmark-sensitive [account]';
const describe = commands.account.subcommands.unmarkSensitive.describe;
const verboseDescribe =
  commands.account.subcommands.unmarkSensitive.verboseDescribe;

export type AccountUnmarkSensitiveArgs = CommonArgs &
  ConfigArgs & {
    account?: string;
  };

async function handler(
  args: ArgumentsCamelCase<AccountUnmarkSensitiveArgs>
): Promise<void> {
  const { account: accountArg, exit } = args;

  warnIfLinkedDirectory(args._);

  const account = await resolveAccountToUpdate({
    accountArg,
    selectPrompt:
      commands.account.subcommands.unmarkSensitive.prompts.selectAccount,
    commandName: 'unmark-sensitive',
  });

  if (!account.sensitive) {
    uiLogger.log(
      commands.account.subcommands.unmarkSensitive.logs.notSensitive(
        account.accountId
      )
    );
    return;
  }

  await confirmSensitiveAccountOperation({
    accountId: account.accountId,
    operation: lib.sensitiveAccount.operations.unmarkSensitive,
    warning:
      commands.account.subcommands.unmarkSensitive.warnings.removesProtection(
        account.accountId
      ),
    confirmationRequired:
      commands.account.subcommands.unmarkSensitive.errors.confirmationRequired(
        account.accountId
      ),
  });

  try {
    setAccountSensitive(account, false);
  } catch (error) {
    logError(error);
    return exit(EXIT_CODES.ERROR);
  }

  uiLogger.success(
    commands.account.subcommands.unmarkSensitive.success.unmarked(
      account.accountId
    )
  );
}

function accountUnmarkSensitiveBuilder(
  yargs: Argv
): Argv<AccountUnmarkSensitiveArgs> {
  yargs.positional('account', {
    describe:
      commands.account.subcommands.unmarkSensitive.options.account.describe,
    type: 'string',
  });

  yargs.example([
    [
      '$0 accounts unmark-sensitive',
      commands.account.subcommands.unmarkSensitive.examples.default,
    ],
    [
      '$0 accounts unmark-sensitive MyAccount',
      commands.account.subcommands.unmarkSensitive.examples.byName,
    ],
  ]);

  return yargs as Argv<AccountUnmarkSensitiveArgs>;
}

const builder = makeYargsBuilder<AccountUnmarkSensitiveArgs>(
  accountUnmarkSensitiveBuilder,
  command,
  verboseDescribe,
  {
    useGlobalOptions: true,
    useConfigOptions: true,
  }
);

const accountUnmarkSensitiveCommand: YargsCommandModule<
  unknown,
  AccountUnmarkSensitiveArgs
> = {
  command,
  describe,
  handler: makeWrappedYargsHandler('account-unmark-sensitive', handler),
  builder,
};

export default accountUnmarkSensitiveCommand;
