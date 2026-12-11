import {
  setFailed,
  warning
} from "../main-36vzaw22.js";
import {
  context
} from "../main-nnwtk8w8.js";
import"../main-6sabwhac.js";
import {
  octokit
} from "../main-fh8gy58w.js";
import {
  HelperInputs
} from "../main-d5wrnkmf.js";

// src/helpers/release-train-slack.ts
class ReleaseTrainSlack extends HelperInputs {
  operation = "";
  slack_token = "";
}
var shortSha = (sha) => sha.slice(0, 7);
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
var createChannel = async (token, teamId, name) => {
  try {
    const { channel } = await slackApi(token, "conversations.create", { name, team_id: teamId });
    return channel?.id;
  } catch (error) {
    if (error.slackError !== "name_taken")
      throw error;
    const { channel } = await slackApi(token, "conversations.create", {
      name: `${name.slice(0, 70)}-${context.runId}`.slice(0, 80),
      team_id: teamId
    });
    return channel?.id;
  }
};
var postToChannel = async (token, channel, text) => {
  try {
    await slackApi(token, "chat.postMessage", { channel, text, unfurl_links: "false" });
  } catch (error) {
    warning(`Could not post to the release train Slack channel: ${error.message}`);
  }
};
var open = async ({
  slack_token,
  slack_team_id = "",
  sre_agent_slack_id,
  channel_prefix = "release",
  sha,
  pr_numbers
}) => {
  const names = JSON.parse(pr_numbers || "[]");
  const passengers = await Promise.all(names.map((pr) => passengerOf(slack_token, pr)));
  const channel = await createChannel(slack_token, slack_team_id, `${channel_prefix}-${context.repo.repo}-${shortSha(sha ?? "")}`.toLowerCase().slice(0, 80));
  if (!channel)
    return JSON.stringify({ channel: "", passengers });
  const invitees = [...new Set([...passengers.map(({ slackId }) => slackId), sre_agent_slack_id].filter(Boolean))];
  if (invitees.length) {
    await slackApi(slack_token, "conversations.invite", { channel, users: invitees.join(","), force: "true" }).catch((error) => warning(error.message));
  }
  return JSON.stringify({ channel, passengers });
};
var announce = async ({ slack_token, channel, sha = "", previous_sha, passengers, spinnaker_url }) => {
  if (!channel)
    return;
  const repoUrl = `${context.serverUrl}/${context.repo.owner}/${context.repo.repo}`;
  const people = JSON.parse(passengers || "[]");
  const passengerList = people.length ? people.map(({ pr, login, slackId }) => `• <${repoUrl}/pull/${pr}|#${pr}>${slackId ? ` <@${slackId}>` : login ? ` @${login}` : ""}`).join(`
`) : "• none found";
  const changes = previous_sha ? `<${repoUrl}/compare/${previous_sha}...${sha}|Changes>` : `<${repoUrl}/commit/${sha}|Commit>`;
  await postToChannel(slack_token, channel, [
    `:bullettrain_front: *The release train for \`${shortSha(sha)}\` has left the station*`,
    "*Passengers:*",
    passengerList,
    `${spinnaker_url ? `<${spinnaker_url}|Spinnaker> · ` : ""}${changes}`,
    "",
    "This channel follows the release until the release train arrives. Once the whole release has finished, the SRE agent analyzes it here, then the channel is archived. If the release train crashes, the crash is posted here."
  ].join(`
`));
};
var analysis = async ({ slack_token, channel, sha = "", analysis_prompt, sre_agent_slack_id = "" }) => {
  if (!channel)
    return;
  const prompt = (analysis_prompt ?? "").replaceAll("{sha}", sha).replaceAll("{short_sha}", shortSha(sha)).replaceAll("{repo}", context.repo.repo).replaceAll("{sre_agent_slack_id}", sre_agent_slack_id);
  if (prompt)
    await postToChannel(slack_token, channel, prompt.slice(0, 3000));
};
var archive = async ({ slack_token, channel }) => {
  if (!channel)
    return;
  try {
    await slackApi(slack_token, "conversations.archive", { channel });
  } catch (error) {
    if (error.slackError !== "already_archived") {
      warning(`Could not archive the release train Slack channel: ${error.message}`);
    }
  }
};
var releaseTrainSlack = async (inputs) => {
  switch (inputs.operation) {
    case "open":
      return open(inputs);
    case "announce":
      await announce(inputs);
      return "";
    case "analysis":
      await analysis(inputs);
      return "";
    case "archive":
      await archive(inputs);
      return "";
    case "post":
      if (inputs.channel && inputs.text)
        await postToChannel(inputs.slack_token, inputs.channel, inputs.text);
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

//# debugId=78A49E3D457C6B1A64756E2164756E21
