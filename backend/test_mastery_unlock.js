import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();
const API_BASE = 'http://127.0.0.1:3000/v1';

async function req(path, method = 'GET', body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : null });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`[${method} ${path}] Failed: ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function runTest() {
  console.log("=== STARTING MASTERY UNLOCK VALIDATION ===");
  try {
    const email = `test_unlock_${Date.now()}@nextbracket.dev`;
    await req('/auth/register', 'POST', { email, password: 'Password123!', fullName: 'Test Unlock' });
    await prisma.user.update({ where: { email }, data: { emailVerified: true } });
    
    const { accessToken: token } = await req('/auth/login', 'POST', { email, password: 'Password123!' });
    const roles = await req('/target-role');
    const feRole = roles.find(r => r.slug === 'frontend-dev');
    
    await req('/profile/me', 'PATCH', { currentTargetRoleId: feRole.id }, token);
    const diagStart = await req('/exam/diagnostic/start', 'POST', { targetRoleId: feRole.id }, token);
    const diagResult = await req(`/exam/${diagStart.examId}/complete`, 'POST', {}, token);
    await req('/roadmap/generate', 'POST', { targetRoleId: feRole.id, minutesPerDay: 60, daysPerWeek: 5, examId: diagStart.examId }, token);
    
    let currentRoadmap = await req('/roadmap/current', 'GET', null, token);
    console.log("1. Initial Roadmap State:");
    for (const rt of currentRoadmap.topics) console.log(`   - [${rt.status}] ${rt.topic.name}`);
    
    const inProgressTopic = currentRoadmap.topics.find(rt => rt.status === 'IN_PROGRESS');
    console.log(`\n2. Starting mastery quiz for: ${inProgressTopic.topic.name}...`);
    const masteryStart = await req('/exam/mastery/start', 'POST', { topicId: inProgressTopic.topicId }, token);
    
    console.log("3. Passing the mastery quiz...");
    // Answer all correctly to ensure we pass
    for (const q of masteryStart.questions) {
      // Find correct option directly from DB since the API hides it
      const dbQ = await prisma.examQuestion.findUnique({ where: { id: q.id } });
      await req(`/exam/${masteryStart.examId}/answer`, 'POST', { questionId: q.id, selectedOption: dbQ.correctOption, timeTakenSec: 5 }, token);
    }
    
    const masteryResult = await req(`/exam/${masteryStart.examId}/complete`, 'POST', {}, token);
    console.log(`   Mastery Exam Score: ${masteryResult.overallScore}%. Status: ${masteryResult.status}`);
    
    console.log("\n4. Fetching new roadmap state...");
    currentRoadmap = await req('/roadmap/current', 'GET', null, token);
    for (const rt of currentRoadmap.topics) console.log(`   - [${rt.status}] ${rt.topic.name}`);
    
    const cssTopic = currentRoadmap.topics.find(rt => rt.topic.name === 'CSS Fundamentals');
    if (cssTopic.status !== 'IN_PROGRESS') {
      throw new Error("CSS Fundamentals did NOT unlock after HTML Fundamentals was mastered!");
    } else {
      console.log("\nSUCCESS! CSS Fundamentals unlocked automatically.");
    }

  } catch(e) {
    console.error("TEST FAILED:", e.message);
  } finally {
    await prisma.$disconnect();
  }
}
runTest();
