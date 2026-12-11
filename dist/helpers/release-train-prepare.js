import {
  info
} from "../main-yjnpkc8r.js";
import {
  context
} from "../main-97aqbx24.js";
import"../main-6sabwhac.js";
import {
  octokit
} from "../main-rbsrtm83.js";
import {
  openChannel,
  postToChannel
} from "../main-y8zjywxc.js";
import {
  shortSha,
  getReleaseTrainCandidates,
  selectVersionWithImage,
  releaseDescription
} from "../main-zwt6bf5w.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-prepare.ts
class ReleaseTrainPrepare extends HelperInputs {
}
var releaseTrainPrepare = async (inputs) => {
  const environment = inputs.environment ?? "production";
  const candidates = await getReleaseTrainCandidates({
    environment,
    maxTrainDurationHours: Number(inputs.max_train_duration_hours ?? 3),
    branch: inputs.branch
  });
  const state = {
    shouldDeploy: false,
    trainAhead: candidates.trainAhead,
    version: "",
    previousSha: candidates.lastTriggeredSha,
    description: "",
    slackChannel: "",
    passengers: [],
    pendingPrs: candidates.pendingPrs,
    pendingShas: candidates.pendingShas
  };
  if (candidates.trainAhead === "stalled" && inputs.slack_token && candidates.slackChannel) {
    await postToChannel(inputs.slack_token, candidates.slackChannel, [
      `:warning: The release train for \`${shortSha(candidates.lastTriggeredSha)}\` left ${candidates.minutesSinceDeparture} minutes ago and has neither arrived nor crashed, so the next release train is waiting behind it.`,
      "Mark it arrived or crashed to let the next release train leave."
    ].join(`
`));
  }
  if (candidates.trainAhead !== "arrived")
    return JSON.stringify(state);
  if (!inputs.image) {
    info("No image template provided, so no version was selected.");
    return JSON.stringify(state);
  }
  const version = await selectVersionWithImage({ commits: candidates.pendingCommits, image: inputs.image });
  if (!version)
    return JSON.stringify(state);
  state.version = version;
  state.description = await releaseDescription({ previousSha: candidates.lastTriggeredSha, version });
  if (inputs.slack_token) {
    const { channel, passengers } = await openChannel({
      token: inputs.slack_token,
      teamId: inputs.slack_team_id,
      sreAgentSlackId: inputs.sre_agent_slack_id,
      channelPrefix: inputs.channel_prefix,
      sha: version,
      prNumbers: candidates.pendingPrs.map(({ pr }) => pr),
      runId: context.runId
    });
    state.slackChannel = channel;
    state.passengers = passengers;
  }
  const { data } = await octokit.repos.createDeployment({
    ref: version,
    environment,
    auto_merge: false,
    required_contexts: [],
    payload: { slack_channel: state.slackChannel },
    ...context.repo
  });
  const deployment_id = "ref" in data ? data.id : undefined;
  if (deployment_id) {
    await octokit.repos.createDeploymentStatus({
      deployment_id,
      state: "success",
      description: "The release train has left the station!",
      target_url: inputs.target_url,
      ...context.repo
    });
  }
  state.shouldDeploy = true;
  info(`Release train for ${shortSha(version)} is ready to leave with ${candidates.pendingPrs.length} passenger(s).`);
  return JSON.stringify(state);
};
export {
  ReleaseTrainPrepare,
  releaseTrainPrepare
};

//# debugId=C5A7DE21C7B371D464756E2164756E21
