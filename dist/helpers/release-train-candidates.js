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

// src/helpers/release-train-candidates.ts
class ReleaseTrainCandidates extends HelperInputs {
}
var prNumberOf = (commit) => Number(commit.commit.message.match(/\(#(\d+)\)/)?.[1]) || undefined;
var trainChannelOf = (deployment) => {
  const payload = typeof deployment?.payload === "string" ? JSON.parse(deployment.payload || "{}") : deployment?.payload;
  return payload?.slack_channel || undefined;
};
var releaseTrainCandidates = async ({
  environment = "production",
  max_train_duration_hours = "3",
  branch
}) => {
  const baseBranch = branch || context.payload.repository?.default_branch || "main";
  const { data: deployments } = await octokit.repos.listDeployments({
    environment,
    per_page: 50,
    ...context.repo
  });
  const lastTriggeredSha = deployments[0]?.sha;
  let trainAhead = "arrived";
  let minutesSinceDeparture = 0;
  let slackChannel;
  if (deployments[0]) {
    const { data: statuses } = await octokit.repos.listDeploymentStatuses({
      deployment_id: deployments[0].id,
      per_page: 100,
      ...context.repo
    });
    const hasArrived = statuses.length > 1;
    minutesSinceDeparture = Math.round((Date.now() - Date.parse(deployments[0].created_at)) / 60000);
    slackChannel = trainChannelOf(deployments[0]);
    const state = statuses[0]?.state ?? "";
    if (["failure", "pending"].includes(state)) {
      trainAhead = "crashed";
    } else if (!hasArrived && minutesSinceDeparture < Number(max_train_duration_hours) * 60) {
      trainAhead = "running";
    } else if (!hasArrived) {
      trainAhead = "stalled";
    }
  }
  const commitsSince = async (base) => {
    try {
      const { data } = await octokit.repos.compareCommitsWithBasehead({
        basehead: `${base}...${baseBranch}`,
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
  const recentCommits = async () => {
    const { data } = await octokit.repos.listCommits({
      sha: baseBranch,
      per_page: 50,
      ...context.repo
    });
    return data.reverse();
  };
  const pendingCommits = (lastTriggeredSha ? await commitsSince(lastTriggeredSha) : undefined) ?? await recentCommits();
  const pendingShas = pendingCommits.map(({ sha }) => sha);
  return JSON.stringify({
    trainAhead,
    lastTriggeredSha: lastTriggeredSha ?? "",
    minutesSinceDeparture,
    slackChannel: slackChannel ?? "",
    pendingShas,
    pendingPrs: pendingCommits.map((commit) => ({ pr: prNumberOf(commit), sha: commit.sha })).filter(({ pr }) => pr),
    commitsInReverseChronologicalOrder: [...pendingShas].reverse().join(" ")
  });
};
export {
  ReleaseTrainCandidates,
  releaseTrainCandidates
};

//# debugId=DE91F594E59854DD64756E2164756E21
