import {
  getExecOutput,
  setFailed,
  warning,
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
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/utils/release-train.ts
var shortSha = (sha) => sha.slice(0, 7);
var prNumberOf = (commit) => Number(commit.commit.message.match(/\(#(\d+)\)/)?.[1]) || undefined;
var trainChannelOf = (deployment) => {
  const payload = typeof deployment?.payload === "string" ? JSON.parse(deployment.payload || "{}") : deployment?.payload;
  return payload?.slack_channel || undefined;
};
var commitsSince = async (base, branch) => {
  try {
    const { data } = await octokit.repos.compareCommitsWithBasehead({
      basehead: `${base}...${branch}`,
      per_page: 100,
      ...context.repo
    });
    const status = data.status ?? "";
    const isComplete = data.commits.length === data.total_commits;
    return ["ahead", "identical"].includes(status) && isComplete ? data.commits : undefined;
  } catch {
    return;
  }
};
var recentCommits = async (branch) => {
  const { data } = await octokit.repos.listCommits({ sha: branch, per_page: 50, ...context.repo });
  return data.reverse();
};
var getReleaseTrainCandidates = async ({
  environment = "production",
  maxTrainDurationHours = 3,
  branch
}) => {
  const baseBranch = branch || context.payload.repository?.default_branch || "main";
  const { data: deployments } = await octokit.repos.listDeployments({ environment, per_page: 50, ...context.repo });
  const lastTriggeredSha = deployments[0]?.sha;
  let trainAhead = "arrived";
  let minutesSinceDeparture = 0;
  let slackChannel = "";
  if (deployments[0]) {
    const { data: statuses } = await octokit.repos.listDeploymentStatuses({
      deployment_id: deployments[0].id,
      per_page: 100,
      ...context.repo
    });
    const hasArrived = statuses.length > 1;
    minutesSinceDeparture = Math.round((Date.now() - Date.parse(deployments[0].created_at)) / 60000);
    slackChannel = trainChannelOf(deployments[0]) ?? "";
    const state = statuses[0]?.state ?? "";
    if (["failure", "pending"].includes(state)) {
      trainAhead = "crashed";
    } else if (!hasArrived && minutesSinceDeparture < maxTrainDurationHours * 60) {
      trainAhead = "running";
    } else if (!hasArrived) {
      trainAhead = "stalled";
    }
  }
  const pendingCommits = (lastTriggeredSha ? await commitsSince(lastTriggeredSha, baseBranch) : undefined) ?? await recentCommits(baseBranch);
  const pendingShas = pendingCommits.map(({ sha }) => sha);
  return {
    trainAhead,
    lastTriggeredSha: lastTriggeredSha ?? "",
    minutesSinceDeparture,
    slackChannel,
    pendingCommits,
    pendingShas,
    pendingPrs: pendingCommits.map((commit) => ({ pr: prNumberOf(commit), sha: commit.sha })).filter((entry) => entry.pr !== undefined),
    commitsInReverseChronologicalOrder: [...pendingShas].reverse().join(" ")
  };
};
var selectVersionWithImage = async ({ commits, image }) => {
  for (const { sha } of [...commits].reverse()) {
    const reference = image.replaceAll("{repo}", context.repo.repo).replaceAll("{sha}", sha);
    const { exitCode, stderr } = await getExecOutput("docker", ["manifest", "inspect", reference], {
      ignoreReturnCode: true,
      silent: true
    });
    if (exitCode === 0)
      return sha;
    if (!/no such manifest|manifest unknown/i.test(stderr)) {
      setFailed(`Could not check for a docker image for ${sha}: ${stderr.trim()}`);
      return;
    }
  }
  info("No new docker image found. Skipping deployment.");
  return;
};
var prNumbersOf = (commits) => commits.map(({ commit }) => commit.message.match(/\(#(\d+)\)/)?.[1]).filter(Boolean);
var releaseDescription = async ({
  previousSha,
  version,
  maxCharacters = 50
}) => {
  let commits;
  if (previousSha) {
    try {
      const { data } = await octokit.repos.compareCommitsWithBasehead({
        basehead: `${previousSha}...${version}`,
        per_page: 100,
        ...context.repo
      });
      if (data.status === "ahead")
        commits = data.commits;
    } catch {
      commits = undefined;
    }
  }
  if (!commits) {
    const { data } = await octokit.repos.getCommit({ ref: version, ...context.repo });
    commits = [data];
  }
  return prNumbersOf(commits).reduce((output, prNumber, index) => {
    if (output.endsWith("..."))
      return output;
    const next = `${output}${index ? ", " : ""}#${prNumber}`;
    return next.length > maxCharacters ? `${output}...` : next;
  }, "");
};

// src/utils/release-train-slack.ts
var slackApi = async (token, method, params) => {
  const response = await fetch(`https://slack.com/api/${method}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: new URLSearchParams(params)
  });
  const data = await response.json();
  if (!data.ok) {
    const error = new Error(`Slack ${method} failed: ${data.error}`);
    error.slackError = data.error;
    throw error;
  }
  return data;
};
var isBot = (user) => user.type === "Bot" || user.login.startsWith("s-");
var passengerOf = async (token, pr) => {
  let login;
  let email;
  try {
    const { data } = await octokit.pulls.get({ pull_number: pr, ...context.repo });
    const pullRequest = data;
    const passenger = isBot(pullRequest.user) ? pullRequest.merged_by ?? pullRequest.user : pullRequest.user;
    login = passenger.login;
    const { data: user } = await octokit.users.getByUsername({ username: login });
    if (!user.email)
      return { pr, login };
    email = user.email;
    const { user: slackUser } = await slackApi(token, "users.lookupByEmail", { email });
    return { pr, login, email, slackId: slackUser?.id };
  } catch (error) {
    warning(`Could not find the Slack user for the passenger of #${pr}: ${error.message}`);
    return { pr, login, email };
  }
};
var parseSlackUserIds = (value) => (value ?? "").split(/[\s,]+/).filter(Boolean);
var openChannel = async ({
  token,
  teamId = "",
  additionalSlackUserIds = [],
  channelPrefix = "release",
  sha,
  prNumbers,
  runId
}) => {
  const passengers = await Promise.all(prNumbers.map((pr) => passengerOf(token, pr)));
  try {
    const name = `${channelPrefix}-${context.repo.repo}-${shortSha(sha)}`.toLowerCase().slice(0, 80);
    let channel;
    try {
      channel = (await slackApi(token, "conversations.create", { name, team_id: teamId })).channel?.id;
    } catch (error) {
      if (error.slackError !== "name_taken")
        throw error;
      channel = (await slackApi(token, "conversations.create", { name: `${name.slice(0, 70)}-${runId}`.slice(0, 80), team_id: teamId })).channel?.id;
    }
    const invitees = [...new Set([...passengers.map(({ slackId }) => slackId), ...additionalSlackUserIds].filter(Boolean))];
    if (channel && invitees.length) {
      await slackApi(token, "conversations.invite", { channel, users: invitees.join(","), force: "true" }).catch((error) => warning(error.message));
    }
    return { channel: channel ?? "", passengers };
  } catch (error) {
    warning(`Could not open the release train Slack channel: ${error.message}`);
    return { channel: "", passengers };
  }
};
var postToChannel = async (token, channel, text) => {
  if (!channel)
    return;
  try {
    await slackApi(token, "chat.postMessage", { channel, text, unfurl_links: "false" });
  } catch (error) {
    warning(`Could not post to the release train Slack channel: ${error.message}`);
  }
};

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
      additionalSlackUserIds: parseSlackUserIds(inputs.additional_slack_user_ids),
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

//# debugId=1C658F7DE685CDCE64756E2164756E21
