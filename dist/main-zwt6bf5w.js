import {
  getExecOutput,
  setFailed,
  info
} from "./main-yjnpkc8r.js";
import {
  context
} from "./main-97aqbx24.js";
import {
  octokit
} from "./main-rbsrtm83.js";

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

export { shortSha, getReleaseTrainCandidates, selectVersionWithImage, releaseDescription };

//# debugId=10BA06FCCBCACBEF64756E2164756E21
