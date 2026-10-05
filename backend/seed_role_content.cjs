const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const dataTopics = {
  'da-excel-basics': {
    resources: [['Excel Fundamentals', 'Microsoft', 'https://support.microsoft.com/en-us/excel', 'DOCUMENTATION']],
    tasks: ['Spreadsheet formulas and references', 'Sorting, filtering, and validation', 'Pivot tables and summary reports', 'Excel foundations quick check'],
  },
  'da-stats-basics': {
    resources: [['Statistics for Data Analysis', 'Khan Academy', 'https://www.khanacademy.org/math/statistics-probability', 'COURSE']],
    tasks: ['Descriptive statistics', 'Probability and distributions', 'Hypothesis testing and confidence intervals', 'Statistics quick check'],
  },
  'da-sql-basics': {
    resources: [['PostgreSQL Tutorial', 'PostgreSQL', 'https://www.postgresql.org/docs/current/tutorial.html', 'DOCUMENTATION']],
    tasks: ['SELECT, WHERE, and ORDER BY', 'JOINs and relational keys', 'GROUP BY and aggregate functions', 'SQL foundations quick check'],
  },
  'da-sql-advanced': {
    resources: [['SQL Performance Explained', 'Use The Index, Luke', 'https://use-the-index-luke.com/', 'ARTICLE']],
    tasks: ['Subqueries and common table expressions', 'Window functions', 'Indexes and query plans', 'Advanced SQL quick check'],
  },
  'da-python-analysis': {
    resources: [['Pandas Getting Started', 'Pandas', 'https://pandas.pydata.org/docs/getting_started/intro_tutorials/', 'DOCUMENTATION']],
    tasks: ['NumPy arrays for analysis', 'Pandas Series and DataFrames', 'Grouping and merging data', 'Python analysis quick check'],
  },
  'da-data-cleaning': {
    resources: [['Tidy Data', 'Hadley Wickham', 'https://vita.had.co.nz/papers/tidy-data.pdf', 'BOOK']],
    tasks: ['Missing values and duplicates', 'Data types and parsing', 'Outlier handling and validation', 'Data cleaning quick check'],
  },
  'da-visualization': {
    resources: [['Matplotlib Tutorials', 'Matplotlib', 'https://matplotlib.org/stable/tutorials/', 'DOCUMENTATION']],
    tasks: ['Choosing an appropriate chart', 'Matplotlib charts', 'Tableau visual analysis', 'Visualization quick check'],
  },
  'da-dashboards': {
    resources: [['Dashboard Design Guide', 'Tableau', 'https://www.tableau.com/learn/articles/dashboard-design', 'ARTICLE']],
    tasks: ['Dashboard layout and hierarchy', 'Filters and interactions', 'Narrative reporting with KPIs', 'Dashboard quick check'],
  },
};

const roleGuides = {
  'ml-engineer': ['Machine Learning Guide', 'Scikit-learn', 'https://scikit-learn.org/stable/user_guide.html'],
  'backend-dev': ['Backend Development Guide', 'MDN', 'https://developer.mozilla.org/en-US/docs/Learn/Server-side'],
  'frontend-dev': ['Frontend Development Guide', 'MDN', 'https://developer.mozilla.org/en-US/docs/Learn'],
  devops: ['DevOps Fundamentals', 'Docker', 'https://docs.docker.com/get-started/'],
};

async function main() {
  const role = await prisma.targetRole.findUnique({ where: { slug: 'data-analyst' } });
  if (!role) throw new Error('Data Analyst role is missing; run seed_roles.cjs first');

  for (const [slug, content] of Object.entries(dataTopics)) {
    const topic = await prisma.topic.findUnique({ where: { slug } });
    if (!topic) throw new Error(`Missing topic: ${slug}`);

    for (const [title, provider, url, type] of content.resources) {
      const resource = await prisma.learningResource.upsert({
        where: { id: `${topic.id}-${slug}-resource` },
        update: { title, provider, url, type, difficulty: 2, estimatedMinutes: 60, qualityScore: 0.9, lastVerifiedAt: new Date() },
        create: { id: `${topic.id}-${slug}-resource`, topicId: topic.id, title, provider, url, type, difficulty: 2, estimatedMinutes: 60, qualityScore: 0.9, lastVerifiedAt: new Date() },
      });
      for (const [index, titleText] of content.tasks.entries()) {
        await prisma.learningTask.upsert({
          where: { id: `${topic.id}-${index + 1}` },
          update: { title: titleText, type: index === 3 ? 'QUIZ_CHECK' : index === 2 ? 'PRACTICE' : 'LEARN', estimatedMinutes: index === 3 ? 10 : 25, sequenceOrder: index + 1, completionType: index === 3 ? 'QUIZ_VERIFIABLE' : 'EXTERNAL_MANUAL', learningResourceId: index < 3 ? resource.id : null },
          create: { id: `${topic.id}-${index + 1}`, topicId: topic.id, title: titleText, type: index === 3 ? 'QUIZ_CHECK' : index === 2 ? 'PRACTICE' : 'LEARN', estimatedMinutes: index === 3 ? 10 : 25, sequenceOrder: index + 1, completionType: index === 3 ? 'QUIZ_VERIFIABLE' : 'EXTERNAL_MANUAL', learningResourceId: index < 3 ? resource.id : null },
        });
      }
    }
  }

  const dataProject = await prisma.project.findFirst({ where: { targetRoleId: role.id, title: 'Data Analyst Business Dashboard' } });
  if (!dataProject) {
    await prisma.project.create({
      data: {
        targetRoleId: role.id,
        title: 'Data Analyst Business Dashboard',
        description: 'Clean a real dataset, analyze trends with SQL/Python, and submit a dashboard with written insights.',
        estimatedHours: 12,
        submissionType: 'github_link',
      },
    });
  }

  // Ensure every selectable role has a minimally complete learning surface.
  // Existing curated content is never overwritten.
  const roles = await prisma.targetRole.findMany({
    include: { roleTopicMaps: { where: { importance: 'CORE' }, include: { topic: true } } },
  });
  for (const targetRole of roles) {
    const guide = roleGuides[targetRole.slug];
    if (!guide) continue;
    for (const map of targetRole.roleTopicMaps) {
      const topic = map.topic;
      const resourceId = `${topic.id}-role-guide-resource`;
      const resource = await prisma.learningResource.upsert({
        where: { id: resourceId },
        update: { lastVerifiedAt: new Date() },
        create: { id: resourceId, topicId: topic.id, title: `${topic.name} — ${guide[0]}`, provider: guide[1], url: guide[2], type: 'DOCUMENTATION', difficulty: 2, estimatedMinutes: 60, qualityScore: 0.75, lastVerifiedAt: new Date() },
      });
      const genericTasks = [
        `${topic.name}: core concepts`,
        `${topic.name}: guided practice`,
        `${topic.name}: applied exercise`,
        `${topic.name}: quick check`,
      ];
      for (const [index, title] of genericTasks.entries()) {
        await prisma.learningTask.upsert({
          where: { id: `${topic.id}-role-${index + 1}` },
          update: { title, learningResourceId: index < 3 ? resource.id : null, sequenceOrder: index + 1 },
          create: { id: `${topic.id}-role-${index + 1}`, topicId: topic.id, title, type: index === 3 ? 'QUIZ_CHECK' : index === 2 ? 'PRACTICE' : 'LEARN', estimatedMinutes: index === 3 ? 10 : 25, sequenceOrder: index + 1, completionType: index === 3 ? 'QUIZ_VERIFIABLE' : 'EXTERNAL_MANUAL', learningResourceId: index < 3 ? resource.id : null },
        });
      }
    }
    const existingProject = await prisma.project.findFirst({ where: { targetRoleId: targetRole.id } });
    if (!existingProject) {
      await prisma.project.create({ data: { targetRoleId: targetRole.id, title: `${targetRole.name} Capstone`, description: `Build and document a practical ${targetRole.name} project covering the core curriculum.`, estimatedHours: 12, submissionType: 'github_link' } });
    }
  }

  console.log('Role learning content seeded');
}

main().catch((error) => { console.error(error); process.exitCode = 1; }).finally(() => prisma.$disconnect());
