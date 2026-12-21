'use strict';

const SITE = 'https://kagetora0812.github.io/nikke-union-match/';
function date(value) {
  return value ? Date.parse(value) : NaN;
}
function count(value) {
  return Number.isSafeInteger(value) && value > 0 ? value : 0;
}
// Do not enable until the public union publisher writes final counts for
// each shared run, including zero. A preview never writes these fields.
function parseActivation(value) {
  if (!value) return null;
  const timestamp = date(value);
  if (!Number.isFinite(timestamp) || timestamp > Date.now()) throw Error('INVALID_UNION_PUSH_ACTIVATION');
  return timestamp;
}
function planRun(run, activation) {
  const commander = count(run.new_listing_count);
  const unionExpected = activation !== null && date(run.executed_at) >= activation;
  if (!unionExpected) return { commander, union: 0, publishedAt: null };
  const publishedAt = date(run.union_push_completed_at);
  if (!Number.isFinite(publishedAt) || publishedAt < date(run.executed_at) ||
      !Number.isSafeInteger(run.union_push_new_count) || run.union_push_new_count < 0) return null;
  return { commander, union: run.union_push_new_count, publishedAt };
}
function planPayload(run, sub, counts) {
  if (!counts) return null;
  const commander = sub.notify_x === true ? counts.commander : 0;
  const since = date(sub.notify_x_union_since);
  const union = sub.notify_x_union === true && Number.isFinite(since) &&
    counts.publishedAt !== null && since <= counts.publishedAt ? counts.union : 0;
  if (!commander && !union) return null;
  const both = commander > 0 && union > 0;
  return {
    title: both ? 'UNION MATCH｜X新着募集' : union ? 'UNION MATCH｜X新着ユニオン' : 'UNION MATCH｜X新着指揮官',
    body: both ? '指揮官募集 ' + commander + '件・ユニオン募集 ' + union + '件が新着です。'
      : union ? '新しいユニオン募集が' + union + '件見つかりました。'
      : '新しい指揮官募集が' + commander + '件見つかりました。',
    type: 'x_new', tag: 'um-x-run-' + run.id,
    url: union && !commander ? SITE + 'index.html?view=union#listPage' : SITE,
  };
}
module.exports = { parseActivation, planRun, planPayload };
