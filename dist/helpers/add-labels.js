import {
  context
} from "../main-6y76shn5.js";
import"../main-6sabwhac.js";
import"../main-f5yyk58g.js";
import {
  octokit
} from "../main-xbrererw.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/add-labels.ts
class AddLabels extends HelperInputs {
  labels = "";
}
var addLabels = ({ labels }) => octokit.issues.addLabels({
  labels: labels.split(`
`),
  issue_number: context.issue.number,
  ...context.repo
});
export {
  AddLabels,
  addLabels
};

//# debugId=60BD84F538EFAE3F64756E2164756E21
