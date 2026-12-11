import {
  context
} from "../main-nnwtk8w8.js";
import"../main-6sabwhac.js";
import"../main-36vzaw22.js";
import {
  octokit
} from "../main-fh8gy58w.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/dispatch-release-train.ts
class DispatchReleaseTrain extends HelperInputs {
}
var dispatchReleaseTrain = async ({ event_type = "release_train" }) => {
  await octokit.repos.createDispatchEvent({ event_type, ...context.repo });
};
export {
  DispatchReleaseTrain,
  dispatchReleaseTrain
};

//# debugId=B5AE710EE543E12A64756E2164756E21
