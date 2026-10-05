import fs from 'fs';
import { PrismaClient } from '@prisma/client';
const prisma = new PrismaClient();

const API_BASE = 'http://127.0.0.1:3000/v1';

async function req(path, method = 'GET', body = null, token = null) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  
  const res = await fetch(`${API_BASE}${path}`, { method, headers, body: body ? JSON.stringify(body) : null });
  const isJson = res.headers.get('content-type')?.includes('application/json');
  const data = isJson ? await res.json() : await res.text();
  if (!res.ok) throw new Error(`[${method} ${path}] Failed: ${res.status} ${JSON.stringify(data)}`);
  return data;
}

async function runTest() {
  console.log("=== STARTING FULL BACKEND END-TO-END TEST ===");
  try {
    const email = `test_${Date.now()}@nextbracket.dev`;
    console.log("1. Registering user...", email);
    await req('/auth/register', 'POST', { email, password: 'Password123!', fullName: 'Test End-to-End' });
    
    // Manually verify email
    await prisma.user.update({ where: { email }, data: { emailVerified: true } });
    
    console.log("2. Logging in...");
    const auth = await req('/auth/login', 'POST', { email, password: 'Password123!' });
    const token = auth.accessToken;
    
    console.log("3. Fetching roles...");
    const roles = await req('/target-role');
    const feRole = roles.find(r => r.slug === 'frontend-dev');
    if (!feRole) throw new Error("Frontend role not found. Seed might have failed.");
    console.log(`   Selected role: ${feRole.name} (${feRole.id})`);
    
    console.log("4. Updating profile goal...");
    await req('/profile/me', 'PATCH', { currentTargetRoleId: feRole.id }, token);
    
    console.log("5. Starting diagnostic exam...");
    const diagStart = await req('/exam/diagnostic/start', 'POST', { targetRoleId: feRole.id }, token);
    const diagId = diagStart.examId;
    console.log(`   Started exam: ${diagId} with ${diagStart.questions.length} questions`);
    
    console.log("6. Answering diagnostic questions...");
    for (const q of diagStart.questions) {
       await req(`/exam/${diagId}/answer`, 'POST', { questionId: q.id, selectedOption: "A", timeTakenSec: 5 }, token);
    }
    
    console.log("7. Completing exam...");
    const diagResult = await req(`/exam/${diagId}/complete`, 'POST', {}, token);
    console.log(`   Score: ${diagResult.overallScore}%`);
    
    console.log("8. Generating roadmap...");
    const roadmap = await req('/roadmap/generate', 'POST', { targetRoleId: feRole.id, minutesPerDay: 60, daysPerWeek: 5, examId: diagId }, token);
    console.log(`   Roadmap created with ID: ${roadmap.id}`);
    
    console.log("9. Fetching current roadmap...");
    const currentRoadmap = await req('/roadmap/current', 'GET', null, token);
    console.log("   Topics in Roadmap:");
    for (const rt of currentRoadmap.topics) {
      console.log(`     - [${rt.status}] ${rt.topic.name} (order: ${rt.sequenceOrder})`);
    }
    
    const inProgressTopic = currentRoadmap.topics.find(rt => rt.status === 'IN_PROGRESS');
    if (!inProgressTopic) throw new Error("No IN_PROGRESS topic found!");
    console.log(`10. Starting mastery quiz for: ${inProgressTopic.topic.name}`);
    const masteryStart = await req('/exam/mastery/start', 'POST', { topicId: inProgressTopic.topicId }, token);
    console.log(`   Started mastery exam: ${masteryStart.examId} with ${masteryStart.questions.length} questions`);
    
    console.log("11. Fetching learning resources for topic...");
    const topicData = await req(`/learning/topic/${inProgressTopic.topicId}`, 'GET', null, token);
    console.log(`   Topic loaded successfully. Found ${topicData.learningTasks.length} tasks.`);
    
    console.log("=== ALL TESTS PASSED SUCCESSFULLY! ===");
  } catch(e) {
    console.error("TEST FAILED:", e.message);
  } finally {
    await prisma.$disconnect();
  }
}
runTest();
