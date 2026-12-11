import {
  context
} from "../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-yjnpkc8r.js";
import {
  octokit
} from "../main-rbsrtm83.js";

// src/helpers/approve-pr.ts
var approvePr = async () => octokit.pulls.createReview({
  pull_number: context.issue.number,
  body: "Approved by bot",
  event: "APPROVE",
  ...context.repo
});
export {
  approvePr
};

//# debugId=036A938A139D6C2F64756E2164756E21
