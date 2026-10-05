const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const feRole = await prisma.targetRole.upsert({
    where: { slug: 'frontend-dev' },
    update: {},
    create: { name: 'Frontend Developer', slug: 'frontend-dev', description: 'Build modern web interfaces.', icon: '🎨' }
  });

  const domain = await prisma.skillDomain.upsert({
    where: { id: 'HTML & CSS Basics' },
    update: {},
    create: { name: 'HTML & CSS Basics', displayOrder: 1 }
  });
  const domainHtml = await prisma.skillDomain.findFirst({ where: { name: 'HTML & CSS Basics' } });

  const topic1 = await prisma.topic.upsert({
    where: { slug: 'html-fundamentals' },
    update: {},
    create: { name: 'HTML Fundamentals', slug: 'html-fundamentals', skillDomainId: domainHtml.id, estimatedHours: 5, masteryThresholdPct: 90 }
  });
  const topic2 = await prisma.topic.upsert({
    where: { slug: 'css-fundamentals' },
    update: {},
    create: { name: 'CSS Fundamentals', slug: 'css-fundamentals', skillDomainId: domainHtml.id, estimatedHours: 10, masteryThresholdPct: 90 }
  });

  await prisma.topicDependency.upsert({
    where: { topicId_prerequisiteTopicId: { topicId: topic2.id, prerequisiteTopicId: topic1.id } },
    update: {},
    create: { topicId: topic2.id, prerequisiteTopicId: topic1.id }
  });

  await prisma.roleTopicMap.upsert({
    where: { targetRoleId_topicId: { targetRoleId: feRole.id, topicId: topic1.id } },
    update: {},
    create: { targetRoleId: feRole.id, topicId: topic1.id, importance: 'CORE', priorityOrder: 1 }
  });
  await prisma.roleTopicMap.upsert({
    where: { targetRoleId_topicId: { targetRoleId: feRole.id, topicId: topic2.id } },
    update: {},
    create: { targetRoleId: feRole.id, topicId: topic2.id, importance: 'CORE', priorityOrder: 2 }
  });

  console.log('Frontend Seeded!');
}

main().catch(console.error).finally(() => prisma.$disconnect());
