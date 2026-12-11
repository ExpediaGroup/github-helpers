import"../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-yjnpkc8r.js";
import"../main-rbsrtm83.js";
import {
  upsertTrainStatus,
  updateTrainStatusIfPresent
} from "../main-xem9t7a9.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-comment.ts
class ReleaseTrainComment extends HelperInputs {
  pull_number = "";
  body = "";
}
var releaseTrainComment = async ({ pull_number, body, mode = "upsert", marker }) => {
  const status = { issue_number: Number(pull_number), body, marker };
  if (mode === "update")
    return updateTrainStatusIfPresent(status);
  return upsertTrainStatus(status);
};
export {
  ReleaseTrainComment,
  releaseTrainComment
};

//# debugId=659C941B00E8293F64756E2164756E21
