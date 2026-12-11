import {
  warning
} from "./main-yjnpkc8r.js";
import {
  context
} from "./main-97aqbx24.js";
import {
  octokit
} from "./main-rbsrtm83.js";
import {
  shortSha
} from "./main-zwt6bf5w.js";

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
var openChannel = async ({
  token,
  teamId = "",
  sreAgentSlackId,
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
    const invitees = [...new Set([...passengers.map(({ slackId }) => slackId), sreAgentSlackId].filter(Boolean))];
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
var archiveChannel = async (token, channel) => {
  if (!channel)
    return;
  try {
    await slackApi(token, "conversations.archive", { channel });
  } catch (error) {
    if (error.slackError !== "already_archived") {
      warning(`Could not archive the release train Slack channel: ${error.message}`);
    }
  }
};
var announceTrain = async ({
  token,
  channel,
  sha,
  previousSha,
  passengers,
  spinnakerUrl
}) => {
  if (!channel)
    return;
  const repoUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}`;
  const passengerList = passengers.length ? passengers.map(({ pr, login, slackId }) => `• <${repoUrl}/pull/${pr}|#${pr}>${slackId ? ` <@${slackId}>` : login ? ` @${login}` : ""}`).join(`
`) : "• none found";
  const changes = previousSha ? `<${repoUrl}/compare/${previousSha}...${sha}|Changes>` : `<${repoUrl}/commit/${sha}|Commit>`;
  await postToChannel(token, channel, [
    `:bullettrain_front: *The release train for \`${shortSha(sha)}\` has left the station*`,
    "*Passengers:*",
    passengerList,
    `${spinnakerUrl ? `<${spinnakerUrl}|Spinnaker> · ` : ""}${changes}`,
    "",
    "This channel follows the release until the release train arrives. Once the whole release has finished, the SRE agent analyzes it here, then the channel is archived. If the release train crashes, the crash is posted here."
  ].join(`
`));
};
var requestAnalysis = async ({
  token,
  channel,
  sha,
  prompt,
  sreAgentSlackId = ""
}) => {
  if (!channel)
    return;
  const text = (prompt ?? "").replaceAll("{sha}", sha).replaceAll("{short_sha}", shortSha(sha)).replaceAll("{repo}", context.repo.repo).replaceAll("{sre_agent_slack_id}", sreAgentSlackId);
  if (text)
    await postToChannel(token, channel, text.slice(0, 3000));
};

export { openChannel, postToChannel, archiveChannel, announceTrain, requestAnalysis };

//# debugId=1DBC41B1CA43551B64756E2164756E21
