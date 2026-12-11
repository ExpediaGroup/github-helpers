import {
  setFailed
} from "../main-yjnpkc8r.js";
import {
  context
} from "../main-97aqbx24.js";
import"../main-6sabwhac.js";
import"../main-rbsrtm83.js";
import {
  openChannel,
  postToChannel,
  archiveChannel,
  announceTrain,
  requestAnalysis
} from "../main-y8zjywxc.js";
import"../main-zwt6bf5w.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-slack.ts
class ReleaseTrainSlack extends HelperInputs {
  operation = "";
  slack_token = "";
}
var releaseTrainSlack = async (inputs) => {
  switch (inputs.operation) {
    case "open": {
      const result = await openChannel({
        token: inputs.slack_token,
        teamId: inputs.slack_team_id,
        sreAgentSlackId: inputs.sre_agent_slack_id,
        channelPrefix: inputs.channel_prefix,
        sha: inputs.sha ?? "",
        prNumbers: JSON.parse(inputs.pr_numbers || "[]"),
        runId: context.runId
      });
      return JSON.stringify(result);
    }
    case "announce":
      await announceTrain({
        token: inputs.slack_token,
        channel: inputs.channel ?? "",
        sha: inputs.sha ?? "",
        previousSha: inputs.previous_sha,
        passengers: JSON.parse(inputs.passengers || "[]"),
        spinnakerUrl: inputs.spinnaker_url
      });
      return "";
    case "analysis":
      await requestAnalysis({
        token: inputs.slack_token,
        channel: inputs.channel ?? "",
        sha: inputs.sha ?? "",
        prompt: inputs.analysis_prompt,
        sreAgentSlackId: inputs.sre_agent_slack_id
      });
      return "";
    case "archive":
      await archiveChannel(inputs.slack_token, inputs.channel ?? "");
      return "";
    case "post":
      await postToChannel(inputs.slack_token, inputs.channel ?? "", inputs.text ?? "");
      return "";
    default:
      setFailed(`Unknown release-train-slack operation: ${inputs.operation}`);
      return "";
  }
};
export {
  ReleaseTrainSlack,
  releaseTrainSlack
};

//# debugId=42D85373BF61F43C64756E2164756E21
