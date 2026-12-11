import"../main-yjnpkc8r.js";
import"../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-rbsrtm83.js";
import {
  getReleaseTrainCandidates
} from "../main-zwt6bf5w.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-candidates.ts
class ReleaseTrainCandidates extends HelperInputs {
}
var releaseTrainCandidates = async ({
  environment = "production",
  max_train_duration_hours = "3",
  branch
}) => {
  const candidates = await getReleaseTrainCandidates({
    environment,
    maxTrainDurationHours: Number(max_train_duration_hours),
    branch
  });
  return JSON.stringify({
    trainAhead: candidates.trainAhead,
    lastTriggeredSha: candidates.lastTriggeredSha,
    minutesSinceDeparture: candidates.minutesSinceDeparture,
    slackChannel: candidates.slackChannel,
    pendingShas: candidates.pendingShas,
    pendingPrs: candidates.pendingPrs,
    commitsInReverseChronologicalOrder: candidates.commitsInReverseChronologicalOrder
  });
};
export {
  ReleaseTrainCandidates,
  releaseTrainCandidates
};

//# debugId=AEB1DF09A37B8E3A64756E2164756E21
