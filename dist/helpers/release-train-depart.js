import"../main-yjnpkc8r.js";
import"../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-rbsrtm83.js";
import {
  announceTrain
} from "../main-y8zjywxc.js";
import {
  shortSha
} from "../main-zwt6bf5w.js";
import {
  updateTrainStatusIfPresent
} from "../main-xem9t7a9.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-depart.ts
class ReleaseTrainDepart extends HelperInputs {
  train_state = "";
  slack_token = "";
}
var releaseTrainDepart = async ({ train_state, slack_token, spinnaker_url }) => {
  const state = JSON.parse(train_state);
  if (!state.shouldDeploy)
    return "";
  await announceTrain({
    token: slack_token,
    channel: state.slackChannel,
    sha: state.version,
    previousSha: state.previousSha,
    passengers: state.passengers,
    spinnakerUrl: spinnaker_url
  });
  const departedIndex = state.pendingShas.indexOf(state.version);
  for (const { pr, sha } of state.pendingPrs) {
    const passengers = state.description ? ` with ${state.description}` : "";
    const body = state.pendingShas.indexOf(sha) <= departedIndex ? `\uD83D\uDE84 Departed on the release train for \`${shortSha(state.version)}\`${passengers}.` : `\uD83D\uDE84 Queued behind the release train for \`${shortSha(state.version)}\`, which just left. It leaves on the next release train.`;
    await updateTrainStatusIfPresent({ issue_number: pr, body });
  }
  return "";
};
export {
  ReleaseTrainDepart,
  releaseTrainDepart
};

//# debugId=BC8250C04EA9007364756E2164756E21
