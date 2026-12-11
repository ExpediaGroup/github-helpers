import {
  context
} from "./main-97aqbx24.js";
import {
  octokit
} from "./main-rbsrtm83.js";

// src/utils/release-train-comment.ts
var DEFAULT_TRAIN_STATUS_MARKER = "<!-- release-train-status -->";
var listAllComments = async (issue_number) => {
  const comments = [];
  for (let page = 1;; page++) {
    const { data } = await octokit.issues.listComments({ issue_number, per_page: 100, page, ...context.repo });
    comments.push(...data);
    if (data.length < 100)
      return comments;
  }
};
var findTrainStatus = async (issue_number, marker) => {
  const comments = await listAllComments(issue_number);
  return comments.find((comment) => comment.user?.type === "Bot" && comment.body?.includes(marker));
};
var upsertTrainStatus = async ({
  issue_number,
  body,
  marker = DEFAULT_TRAIN_STATUS_MARKER
}) => {
  const existing = await findTrainStatus(issue_number, marker);
  const fullBody = `${marker}
${body}`;
  if (existing?.body === fullBody)
    return;
  if (existing)
    return octokit.issues.updateComment({ comment_id: existing.id, body: fullBody, ...context.repo });
  return octokit.issues.createComment({ issue_number, body: fullBody, ...context.repo });
};
var updateTrainStatusIfPresent = async ({
  issue_number,
  body,
  marker = DEFAULT_TRAIN_STATUS_MARKER
}) => {
  const existing = await findTrainStatus(issue_number, marker);
  if (!existing)
    return;
  const fullBody = `${marker}
${body}`;
  if (existing.body === fullBody)
    return;
  return octokit.issues.updateComment({ comment_id: existing.id, body: fullBody, ...context.repo });
};

export { upsertTrainStatus, updateTrainStatusIfPresent };

//# debugId=706D3DD1652F934F64756E2164756E21
