import {
  info
} from "../main-yjnpkc8r.js";
import {
  context
} from "../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-rbsrtm83.js";
import {
  getRequiredCodeOwnersEntries
} from "../main-kbrdwf86.js";
import"../main-mrsxctx5.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/are-reviewers-required.ts
class AreReviewersRequired extends HelperInputs {
  teams = "";
}
var areReviewersRequired = async ({ teams }) => {
  const prNumber = context.issue.number;
  const teamsList = teams?.split(`
`);
  const requiredCodeOwnersEntries = (await getRequiredCodeOwnersEntries(prNumber)).map(({ owners }) => owners).flat();
  const notRequiredTeams = teamsList.filter((team) => !requiredCodeOwnersEntries.includes(team));
  if (notRequiredTeams.length) {
    info(`${notRequiredTeams.join(", ")} not in list of required reviewers (${requiredCodeOwnersEntries.join(", ")})`);
    return false;
  }
  return true;
};
export {
  AreReviewersRequired,
  areReviewersRequired
};

//# debugId=B51FFD8171257BBC64756E2164756E21
