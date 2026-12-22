import {
  context
} from "../main-6y76shn5.js";
import"../main-6sabwhac.js";
import {
  info
} from "../main-f5yyk58g.js";
import"../main-xbrererw.js";
import {
  getCoreMemberLogins
} from "../main-ev74na3n.js";
import"../main-ch78bzha.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/is-user-core-member.ts
class IsUserCoreMember extends HelperInputs {
}
var isUserCoreMember = async ({ pull_number, login = context.actor, codeowners_overrides }) => {
  const pullNumber = Number(pull_number);
  const coreMembers = await getCoreMemberLogins({ pull_number: pullNumber, codeowners_overrides });
  info(`Checking if ${login} is a core member for pull request ${pullNumber}`);
  info(`Core members: ${coreMembers.join(", ")}`);
  return coreMembers.includes(login);
};
export {
  IsUserCoreMember,
  isUserCoreMember
};

//# debugId=56115FFF33C3BAA764756E2164756E21
