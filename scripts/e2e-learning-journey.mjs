import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const baseUrl = process.env.NEXTBRACKET_BASE_URL || 'http://127.0.0.1:8080';
const mailpitUrl = process.env.MAILPIT_URL || 'http://127.0.0.1:8025';
const email = `journey-${randomUUID()}@nextbracket.test`;
const reviewerEmail = `reviewer-${randomUUID()}@nextbracket.test`;
const reviewerPassword = 'Reviewer-test-Password-42!';
const repoRoot = fileURLToPath(new URL('../', import.meta.url));
for (const endpoint of [baseUrl, mailpitUrl]) {
  const url = new URL(endpoint);
  assert.equal(url.protocol, 'http:', 'This test is for the loopback-only local stack');
  assert.ok(
    ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname),
    'This test must not create test accounts on a remote service',
  );
}
const sessions = new Map([
  ['learner', { cookies: new Map(), csrfToken: undefined }],
  ['reviewer', { cookies: new Map(), csrfToken: undefined }],
]);

function absorbCookies(response, session) {
  for (const value of response.headers.getSetCookie()) {
    const [cookie] = value.split(';', 1);
    const separator = cookie.indexOf('=');
    if (separator > 0) {
      session.cookies.set(cookie.slice(0, separator), cookie.slice(separator + 1));
    }
  }
  session.csrfToken = session.cookies.get('nb_csrf') || session.csrfToken;
}

async function api(path, { method = 'GET', body, expectedStatus, sessionName = 'learner' } = {}) {
  const session = sessions.get(sessionName);
  assert.ok(session, `Unknown session ${sessionName}`);
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (session.cookies.size) {
    headers.Cookie = [...session.cookies]
      .map(([key, value]) => `${key}=${value}`)
      .join('; ');
  }
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method) && session.csrfToken) {
    headers['X-CSRF-Token'] = session.csrfToken;
  }

  const response = await fetch(new URL(path, baseUrl), {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  absorbCookies(response, session);
  const text = await response.text();
  let result;
  try {
    result = text ? JSON.parse(text) : undefined;
  } catch {
    throw new Error(`${method} ${path} returned non-JSON (${response.status})`);
  }
  const expected = expectedStatus ?? (method === 'POST' ? 201 : 200);
  assert.equal(
    response.status,
    expected,
    `${method} ${path} returned ${response.status}: ${text}`,
  );
  return result;
}

function testAnswerKeys(examId) {
  // The test oracle reads keys from PostgreSQL only; the learner API is separately checked for leakage.
  const query = `
    import { PrismaClient } from '@prisma/client';
    const prisma = new PrismaClient();
    const examId = process.argv[1];
    try {
      const questions = await prisma.examQuestion.findMany({
        where: { examId },
        select: { id: true, correctOption: true },
      });
      console.log(JSON.stringify(Object.fromEntries(
        questions.map(({ id, correctOption }) => [id, correctOption]),
      )));
    } finally {
      await prisma.$disconnect();
    }
  `;
  const output = execFileSync(
    'docker',
    [
      'compose',
      '-f',
      'docker-compose.dev.yml',
      'exec',
      '-T',
      'backend',
      'node',
      '--input-type=module',
      '-e',
      query,
      examId,
    ],
    { cwd: repoRoot, encoding: 'utf8' },
  );
  return JSON.parse(output.trim().split('\n').at(-1));
}

function createReviewer() {
  const setup = `
    import { PrismaClient } from '@prisma/client';
    import bcrypt from 'bcrypt';
    const prisma = new PrismaClient();
    try {
      await prisma.user.create({
        data: {
          email: process.argv[1],
          fullName: 'E2E Project Reviewer',
          passwordHash: await bcrypt.hash(process.argv[2], 10),
          emailVerified: true,
          role: 'ADMIN',
        },
      });
    } finally {
      await prisma.$disconnect();
    }
  `;
  execFileSync(
    'docker',
    [
      'compose',
      '-f',
      'docker-compose.dev.yml',
      'exec',
      '-T',
      'backend',
      'node',
      '--input-type=module',
      '-e',
      setup,
      reviewerEmail,
      reviewerPassword,
    ],
    { cwd: repoRoot, stdio: 'ignore' },
  );
}

async function waitForVerificationCode() {
  const deadline = Date.now() + 20_000;
  while (Date.now() < deadline) {
    const listResponse = await fetch(new URL('/api/v1/messages?limit=50', mailpitUrl));
    assert.equal(listResponse.status, 200, 'Mailpit message API must be available');
    const list = await listResponse.json();
    const messages = list.messages ?? [];
    const message = messages.find((item) =>
      JSON.stringify(item).toLowerCase().includes(email.toLowerCase()),
    );
    if (message) {
      const id = message.ID ?? message.Id ?? message.id;
      assert.ok(id, 'Mailpit message must include an id');
      const detailResponse = await fetch(new URL(`/api/v1/message/${id}`, mailpitUrl));
      assert.equal(detailResponse.status, 200, 'Mailpit must return the verification message');
      const detail = await detailResponse.json();
      const content = [detail.HTML, detail.Text, detail.html, detail.text]
        .filter((value) => typeof value === 'string')
        .join('\n');
      const code = content.match(/verification code is:[\s\S]*?>\s*(\d{6})\s*</i)?.[1]
        ?? content.match(/\b(\d{6})\b/)?.[1];
      if (code) return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`No verification email arrived for ${email}`);
}

async function answerExam(examId, questions, { incorrect = false } = {}) {
  assert.ok(Array.isArray(questions) && questions.length > 0, 'Exam should deliver questions');
  const answerKeys = testAnswerKeys(examId);
  for (const question of questions) {
    assert.equal(
      Object.hasOwn(question, 'correctOption'),
      false,
      'Question delivery must never reveal the correct answer',
    );
    const correctOption = answerKeys[question.id];
    assert.ok(question.options?.[correctOption], 'Test oracle answer must be a delivered option');
    const selectedOption = incorrect
      ? Object.keys(question.options).find((option) => option !== correctOption)
      : correctOption;
    assert.ok(['A', 'B', 'C', 'D'].includes(selectedOption), 'Question must have answer options');
    await api(`/v1/exam/${examId}/answer`, {
      method: 'POST',
      body: { questionId: question.id, selectedOption, timeTakenSec: 1 },
    });
  }
}

function step(message) {
  console.log(`PASS ${message}`);
}

await api('/v1/auth/csrf');
await api('/v1/auth/register', {
  method: 'POST',
  body: { email, fullName: 'Learning Journey E2E', password: 'Journey-test-Password-42!' },
});
step('signup and verification email delivery');

const otp = await waitForVerificationCode();
await api('/v1/auth/otp/verify', { method: 'POST', body: { email, otp } });
await api('/v1/auth/login', {
  method: 'POST',
  body: { email, password: 'Journey-test-Password-42!' },
});
const session = await api('/v1/auth/session');
assert.equal(session.email, email);
step('email verification and cookie-based login');

const goals = await api('/v1/goals');
const goal = goals.find((item) => item.slug === 'backend-dev');
assert.ok(goal, 'Seeded Backend Developer goal must be available');
const goalDetails = await api(`/v1/goals/${goal.id}`);
assert.ok(goalDetails, 'Selected goal overview data must load');
await api('/v1/goals/select', { method: 'POST', body: { goalId: goal.id } });
step('database-backed goal catalog, overview, and enrollment');

const sandbox = await api('/v1/code-execution/run', {
  method: 'POST',
  body: { language: 'python', code: 'print("sandbox-ready")' },
});
assert.match(sandbox.output, /sandbox-ready/);
assert.equal(sandbox.exitCode, 0);
step('authenticated code practice through isolated runner');

const diagnostic = await api('/v1/exam/diagnostic/start', {
  method: 'POST',
  body: { targetRoleId: goal.id },
});
await answerExam(diagnostic.examId, diagnostic.questions);
const diagnosticResult = await api(`/v1/exam/${diagnostic.examId}/complete`, { method: 'POST' });
assert.equal(diagnosticResult.status, 'COMPLETED');
await api(`/v1/exam/${diagnostic.examId}/result`);
step(`diagnostic assessment and result (${diagnostic.questions.length} questions)`);

const roadmap = await api('/v1/roadmap/generate', {
  method: 'POST',
  body: {
    targetRoleId: goal.id,
    minutesPerDay: 480,
    daysPerWeek: 7,
    examId: diagnostic.examId,
  },
});
assert.ok(roadmap.roadmapId ?? roadmap.id, 'Roadmap generation should return an id');
await api(`/v1/skill-gap/${goal.id}`);
const commitment = await api('/v1/time-commitment/calculate', {
  method: 'POST',
  body: { minutesPerDay: 480, daysPerWeek: 7, remainingHours: goalDetails.estimatedTotalHours },
});
assert.ok(commitment.estimatedWeeks > 0);
await api('/v1/dashboard');
step('skill gaps, effort estimate, personalized roadmap, and dashboard');

const topicCount = goalDetails.domains.reduce((count, domain) => count + domain.topics.length, 0);
assert.ok(topicCount > 0, 'Selected goal should include required learning topics');
const quickChecksDone = new Set();
for (let index = 0; index < topicCount; index += 1) {
  const activeRoadmap = await api('/v1/roadmap/current');
  const topic = activeRoadmap.topics.find((item) => item.status === 'IN_PROGRESS');
  assert.ok(topic, `Roadmap should unlock a topic for learning step ${index + 1}`);
  const topicId = topic.topicId;
  await api(`/v1/learning/topic/${topicId}`);

  await api('/v1/daily-plan/today');
  for (const inProgressTopic of activeRoadmap.topics.filter((item) => item.status === 'IN_PROGRESS')) {
    if (quickChecksDone.has(inProgressTopic.topicId)) continue;
    const quickCheck = await api('/v1/exam/quick-check/start', {
      method: 'POST',
      body: { topicId: inProgressTopic.topicId },
    });
    await answerExam(quickCheck.examId, quickCheck.questions);
    await api(`/v1/exam/${quickCheck.examId}/complete`, { method: 'POST' });
    quickChecksDone.add(inProgressTopic.topicId);
  }

  const dailyPlan = await api('/v1/daily-plan/today');
  assert.ok(Array.isArray(dailyPlan.tasks), 'Daily plan should contain scheduled learning tasks');
  for (const task of dailyPlan.tasks) {
    if (task.status === 'PENDING') {
      assert.notEqual(task.type, 'QUIZ_CHECK', 'Quick-check tasks must be verified by the quiz flow');
      await api(`/v1/daily-plan/tasks/${task.id}/complete`, { method: 'PATCH' });
    }
  }

  let mastery = await api('/v1/exam/mastery/start', {
    method: 'POST',
    body: { topicId },
  });
  if (index === 0) {
    await answerExam(mastery.examId, mastery.questions, { incorrect: true });
    const failed = await api(`/v1/exam/${mastery.examId}/complete`, { method: 'POST' });
    assert.equal(failed.status, 'FAILED', 'Deliberately incorrect answers should fail mastery');
    const remediation = await api(`/v1/remediation/plan/${mastery.examId}`, { method: 'POST' });
    assert.ok(remediation.tasks.length > 0, 'Failed mastery should create remediation tasks');
    const latestRemediation = await api(`/v1/remediation/topic/${topicId}/latest`);
    assert.equal(latestRemediation.plan.id, remediation.id);
    for (const task of remediation.tasks) {
      await api(`/v1/remediation/task/${task.id}/complete`, { method: 'POST' });
    }
    step('failed mastery, persisted remediation, and retry eligibility');

    mastery = await api('/v1/exam/mastery/start', {
      method: 'POST',
      body: { topicId },
    });
  }
  await answerExam(mastery.examId, mastery.questions);
  const masteryResult = await api(`/v1/exam/${mastery.examId}/complete`, { method: 'POST' });
  assert.equal(masteryResult.status, 'PASSED', `Mastery should pass for topic ${topicId}`);
}
step(`quick checks and all ${topicCount} mastery gates`);

const projects = await api(`/v1/projects?roleId=${encodeURIComponent(goal.id)}`);
assert.ok(projects.length > 0, 'Selected goal must include a required project');
const submissions = [];
for (const project of projects) {
  const submission = await api(`/v1/projects/${project.id}/submit`, {
    method: 'POST',
    body: {
      repoUrl: 'https://example.com/nextbracket-e2e-project',
      notes: 'Local end-to-end test submission.',
    },
  });
  submissions.push(submission);
}
createReviewer();
await api('/v1/auth/csrf', { sessionName: 'reviewer' });
await api('/v1/auth/login', {
  method: 'POST',
  body: { email: reviewerEmail, password: reviewerPassword },
  sessionName: 'reviewer',
});
for (const submission of submissions) {
  await api(`/v1/projects/submissions/${submission.id}/evaluate`, {
    method: 'PATCH',
    body: { status: 'APPROVED', feedback: 'Approved by the local E2E reviewer.' },
    sessionName: 'reviewer',
  });
}
step('project submission and authorized reviewer approval');

const finalAssessment = await api('/v1/exam/final/start', { method: 'POST' });
await answerExam(finalAssessment.examId, finalAssessment.questions);
const finalResult = await api(`/v1/exam/${finalAssessment.examId}/complete`, { method: 'POST' });
assert.equal(finalResult.status, 'PASSED');
step('final goal assessment and goal mastery');

const eligibility = await api(`/v1/certificates/eligibility/${goal.id}`);
assert.equal(eligibility.eligible, true, 'Certificate eligibility requires every completion gate');
const certificate = await api('/v1/certificates/issue', {
  method: 'POST',
  body: { targetRoleId: goal.id },
});
assert.ok(certificate.certificateCode);
const verification = await api(`/v1/certificates/verify/${certificate.certificateCode}`);
assert.equal(verification.status, 'VALID');
assert.equal(verification.goal, goal.name);
await api('/v1/auth/logout', { method: 'POST' });
await api('/v1/auth/session', { expectedStatus: 401 });
step('certificate eligibility, issuance, public verification, and logout');

console.log(`Full learning journey E2E passed for ${email}`);
