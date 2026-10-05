import { PrismaClient, ResourceType, LearningTaskType, TaskCompletionType, RoleImportance } from '@prisma/client';
import * as fs from 'fs';
import * as path from 'path';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding NextBracket database...');

  const mlRole = await prisma.targetRole.upsert({
    where: { slug: 'ml-engineer' },
    update: {},
    create: {
      name: 'Machine Learning Engineer',
      slug: 'ml-engineer',
      description: 'Build the skills to understand, develop, evaluate, and deploy machine learning systems.',
      icon: '🤖',
    },
  });
  
  const roles = [
    { name: 'Backend Developer', slug: 'backend-dev', icon: '⚙️', description: 'Master server-side development with Python, APIs, and databases.' },
    { name: 'Frontend Developer', slug: 'frontend-dev', icon: '🎨', description: 'Build modern web interfaces with HTML, CSS, JavaScript and React.' },
    { name: 'Data Analyst', slug: 'data-analyst', icon: '📊', description: 'Extract insights from data using SQL, Python, and visualization tools.' },
    { name: 'DevOps Engineer', slug: 'devops', icon: '🚀', description: 'Automate deployments and manage cloud infrastructure.' },
  ];
  const rolesBySlug: Record<string, { id: string }> = { 'ml-engineer': mlRole };
  for (const r of roles) {
    rolesBySlug[r.slug] = await prisma.targetRole.upsert({
      where: { slug: r.slug },
      update: { name: r.name, description: r.description, icon: r.icon },
      create: r,
    });
  }

  const domains = [
    { name: 'Python Foundations', displayOrder: 1 },
    { name: 'Mathematics & Statistics', displayOrder: 2 },
    { name: 'Data Engineering', displayOrder: 3 },
    { name: 'Machine Learning Core', displayOrder: 4 },
    { name: 'Advanced ML', displayOrder: 5 },
    { name: 'Deep Learning', displayOrder: 6 },
    { name: 'ML Engineering', displayOrder: 7 },
    { name: 'Projects', displayOrder: 8 },
    { name: 'Backend Foundations', displayOrder: 9 },
    { name: 'API Development', displayOrder: 10 },
    { name: 'Data & Security', displayOrder: 11 },
    { name: 'Testing & Delivery', displayOrder: 12 },
  ];
  
  const domainMap: Record<string, string> = {};
  for (const d of domains) {
    const sd = await prisma.skillDomain.upsert({
      where: { name: d.name },
      update: { displayOrder: d.displayOrder },
      create: d,
    });
    domainMap[d.name] = sd.id;
  }

  const topicsData = [
    { name: 'Python Basics', slug: 'python-basics', domain: 'Python Foundations', estimatedHours: 8, order: 1 },
    { name: 'Python Functions & OOP', slug: 'python-functions-oop', domain: 'Python Foundations', estimatedHours: 10, order: 2 },
    { name: 'Python Libraries (NumPy & Pandas)', slug: 'python-numpy-pandas', domain: 'Python Foundations', estimatedHours: 12, order: 3 },
    { name: 'Linear Algebra', slug: 'linear-algebra', domain: 'Mathematics & Statistics', estimatedHours: 15, order: 4 },
    { name: 'Probability & Statistics', slug: 'probability-statistics', domain: 'Mathematics & Statistics', estimatedHours: 15, order: 5 },
    { name: 'Data Cleaning & EDA', slug: 'data-cleaning-eda', domain: 'Data Engineering', estimatedHours: 10, order: 6 },
    { name: 'Data Visualization', slug: 'data-visualization', domain: 'Data Engineering', estimatedHours: 8, order: 7 },
    { name: 'Feature Engineering', slug: 'feature-engineering', domain: 'Data Engineering', estimatedHours: 12, order: 8 },
    { name: 'Supervised Learning', slug: 'supervised-learning', domain: 'Machine Learning Core', estimatedHours: 20, order: 9 },
    { name: 'Unsupervised Learning', slug: 'unsupervised-learning', domain: 'Machine Learning Core', estimatedHours: 15, order: 10 },
    { name: 'Model Evaluation & Validation', slug: 'model-evaluation', domain: 'Machine Learning Core', estimatedHours: 12, order: 11 },
    { name: 'Ensemble Methods', slug: 'ensemble-methods', domain: 'Advanced ML', estimatedHours: 12, order: 12 },
    { name: 'Hyperparameter Tuning', slug: 'hyperparameter-tuning', domain: 'Advanced ML', estimatedHours: 8, order: 13 },
    { name: 'Neural Networks Fundamentals', slug: 'neural-networks', domain: 'Deep Learning', estimatedHours: 20, order: 14 },
    { name: 'Convolutional Neural Networks', slug: 'cnn', domain: 'Deep Learning', estimatedHours: 15, order: 15 },
    { name: 'Recurrent Networks & Transformers', slug: 'rnn-transformers', domain: 'Deep Learning', estimatedHours: 18, order: 16 },
    { name: 'ML Model Deployment', slug: 'ml-deployment', domain: 'ML Engineering', estimatedHours: 15, order: 17 },
    { name: 'MLOps & Pipelines', slug: 'mlops', domain: 'ML Engineering', estimatedHours: 12, order: 18 },
    { name: 'Capstone Project', slug: 'capstone-ml', domain: 'Projects', estimatedHours: 40, order: 19 },
    { name: 'Backend API Fundamentals', slug: 'backend-api-fundamentals', domain: 'API Development', estimatedHours: 16, order: 20 },
    { name: 'SQL & Relational Data', slug: 'backend-sql-data', domain: 'Data & Security', estimatedHours: 14, order: 21 },
    { name: 'Authentication & Security', slug: 'backend-auth-security', domain: 'Data & Security', estimatedHours: 14, order: 22 },
    { name: 'Testing & Deployment', slug: 'backend-testing-deployment', domain: 'Testing & Delivery', estimatedHours: 14, order: 23 },
  ];

  const topicMap: Record<string, string> = {};
  for (const t of topicsData) {
    const topic = await prisma.topic.upsert({
      where: { slug: t.slug },
      update: {
        name: t.name,
        skillDomainId: domainMap[t.domain],
        estimatedHours: t.estimatedHours,
        masteryThresholdPct: 90,
      },
      create: {
        name: t.name,
        slug: t.slug,
        skillDomainId: domainMap[t.domain],
        estimatedHours: t.estimatedHours,
        masteryThresholdPct: 90,
      },
    });
    topicMap[t.slug] = topic.id;
  }

  const dependencies = [
    ['python-functions-oop', 'python-basics'],
    ['python-numpy-pandas', 'python-functions-oop'],
    ['data-cleaning-eda', 'python-numpy-pandas'],
    ['data-visualization', 'data-cleaning-eda'],
    ['feature-engineering', 'data-cleaning-eda'],
    ['feature-engineering', 'probability-statistics'],
    ['supervised-learning', 'python-numpy-pandas'],
    ['supervised-learning', 'linear-algebra'],
    ['supervised-learning', 'probability-statistics'],
    ['supervised-learning', 'feature-engineering'],
    ['unsupervised-learning', 'supervised-learning'],
    ['model-evaluation', 'supervised-learning'],
    ['ensemble-methods', 'model-evaluation'],
    ['hyperparameter-tuning', 'model-evaluation'],
    ['neural-networks', 'linear-algebra'],
    ['neural-networks', 'supervised-learning'],
    ['cnn', 'neural-networks'],
    ['rnn-transformers', 'neural-networks'],
    ['ml-deployment', 'model-evaluation'],
    ['mlops', 'ml-deployment'],
    ['capstone-ml', 'ensemble-methods'],
    ['capstone-ml', 'ml-deployment'],
    ['backend-api-fundamentals', 'python-basics'],
    ['backend-sql-data', 'python-basics'],
    ['backend-auth-security', 'backend-api-fundamentals'],
    ['backend-auth-security', 'backend-sql-data'],
    ['backend-testing-deployment', 'backend-auth-security'],
  ];
  
  for (const [topicSlug, prereqSlug] of dependencies) {
    if (topicMap[topicSlug] && topicMap[prereqSlug]) {
      await prisma.topicDependency.upsert({
        where: { topicId_prerequisiteTopicId: { topicId: topicMap[topicSlug], prerequisiteTopicId: topicMap[prereqSlug] } },
        update: {},
        create: { topicId: topicMap[topicSlug], prerequisiteTopicId: topicMap[prereqSlug] },
      });
    }
  }

  const mlTopicSlugs = topicsData
    .filter((topic) => !topic.slug.startsWith('backend-'))
    .map((topic) => topic.slug);
  let priorityOrder = 1;
  for (const topicSlug of mlTopicSlugs) {
    await prisma.roleTopicMap.upsert({
      where: {
        targetRoleId_topicId: {
          targetRoleId: mlRole.id,
          topicId: topicMap[topicSlug],
        },
      },
      update: { importance: RoleImportance.CORE, priorityOrder },
      create: {
        targetRoleId: mlRole.id,
        topicId: topicMap[topicSlug],
        importance: RoleImportance.CORE,
        priorityOrder: priorityOrder++,
      },
    });
  }

  const backendRole = rolesBySlug['backend-dev'];
  const backendTopics = [
    'python-basics',
    'backend-api-fundamentals',
    'backend-sql-data',
    'backend-auth-security',
    'backend-testing-deployment',
  ];
  await prisma.roleTopicMap.deleteMany({
    where: {
      targetRoleId: mlRole.id,
      // Python Basics is shared by both ML and Backend and is required by
      // Python Functions & OOP in the ML curriculum. Only remove the
      // backend-specific topics from the ML role.
      topicId: { in: backendTopics.filter((slug) => slug.startsWith('backend-')).map((slug) => topicMap[slug]) },
    },
  });
  for (const [index, slug] of backendTopics.entries()) {
    await prisma.roleTopicMap.upsert({
      where: {
        targetRoleId_topicId: {
          targetRoleId: backendRole.id,
          topicId: topicMap[slug],
        },
      },
      update: { importance: RoleImportance.CORE, priorityOrder: index + 1 },
      create: {
        targetRoleId: backendRole.id,
        topicId: topicMap[slug],
        importance: RoleImportance.CORE,
        priorityOrder: index + 1,
      },
    });
  }

  const learningTasksData = [
    { topicSlug: 'python-basics', title: 'Variables, Data Types & Operators', type: LearningTaskType.LEARN, minutes: 20, order: 1 },
    { topicSlug: 'python-basics', title: 'Control Flow: if/else and loops', type: LearningTaskType.LEARN, minutes: 25, order: 2 },
    { topicSlug: 'python-basics', title: 'Lists, Tuples, Dicts & Sets', type: LearningTaskType.LEARN, minutes: 25, order: 3 },
    { topicSlug: 'python-basics', title: 'Python Basics Practice Exercises', type: LearningTaskType.PRACTICE, minutes: 30, order: 4 },
    { topicSlug: 'python-basics', title: 'Python Basics Quick Check', type: LearningTaskType.QUIZ_CHECK, minutes: 10, order: 5 },
    { topicSlug: 'python-functions-oop', title: 'Defining & Calling Functions', type: LearningTaskType.LEARN, minutes: 20, order: 1 },
    { topicSlug: 'python-functions-oop', title: 'Scope, Closures & Decorators', type: LearningTaskType.LEARN, minutes: 25, order: 2 },
    { topicSlug: 'python-functions-oop', title: 'Classes, Inheritance & OOP Principles', type: LearningTaskType.LEARN, minutes: 30, order: 3 },
    { topicSlug: 'python-functions-oop', title: 'OOP Practice: Build a Class Hierarchy', type: LearningTaskType.PRACTICE, minutes: 35, order: 4 },
    { topicSlug: 'python-functions-oop', title: 'Functions & OOP Quick Check', type: LearningTaskType.QUIZ_CHECK, minutes: 10, order: 5 },
    { topicSlug: 'python-numpy-pandas', title: 'NumPy Arrays & Operations', type: LearningTaskType.LEARN, minutes: 25, order: 1 },
    { topicSlug: 'python-numpy-pandas', title: 'NumPy Broadcasting & Linear Algebra', type: LearningTaskType.LEARN, minutes: 20, order: 2 },
    { topicSlug: 'python-numpy-pandas', title: 'Pandas DataFrames & Series', type: LearningTaskType.LEARN, minutes: 25, order: 3 },
    { topicSlug: 'python-numpy-pandas', title: 'Pandas Data Manipulation Practice', type: LearningTaskType.PRACTICE, minutes: 35, order: 4 },
    { topicSlug: 'linear-algebra', title: 'Vectors & Matrices', type: LearningTaskType.LEARN, minutes: 30, order: 1 },
    { topicSlug: 'linear-algebra', title: 'Matrix Operations & Transformations', type: LearningTaskType.LEARN, minutes: 30, order: 2 },
    { topicSlug: 'linear-algebra', title: 'Eigenvalues & Eigenvectors', type: LearningTaskType.LEARN, minutes: 30, order: 3 },
    { topicSlug: 'linear-algebra', title: 'Linear Algebra Practice', type: LearningTaskType.PRACTICE, minutes: 35, order: 4 },
    { topicSlug: 'probability-statistics', title: 'Probability Fundamentals', type: LearningTaskType.LEARN, minutes: 30, order: 1 },
    { topicSlug: 'probability-statistics', title: 'Distributions & Expected Value', type: LearningTaskType.LEARN, minutes: 30, order: 2 },
    { topicSlug: 'probability-statistics', title: 'Statistical Inference & Hypothesis Testing', type: LearningTaskType.LEARN, minutes: 35, order: 3 },
    { topicSlug: 'probability-statistics', title: 'Statistics Practice', type: LearningTaskType.PRACTICE, minutes: 35, order: 4 },
    { topicSlug: 'supervised-learning', title: 'Linear & Logistic Regression', type: LearningTaskType.LEARN, minutes: 30, order: 1 },
    { topicSlug: 'supervised-learning', title: 'Decision Trees & Random Forests', type: LearningTaskType.LEARN, minutes: 30, order: 2 },
    { topicSlug: 'supervised-learning', title: 'SVMs & K-Nearest Neighbors', type: LearningTaskType.LEARN, minutes: 25, order: 3 },
    { topicSlug: 'supervised-learning', title: 'Build a Classification Model with sklearn', type: LearningTaskType.PRACTICE, minutes: 45, order: 4 },
    { topicSlug: 'neural-networks', title: 'Perceptrons & Activation Functions', type: LearningTaskType.LEARN, minutes: 30, order: 1 },
    { topicSlug: 'neural-networks', title: 'Backpropagation & Gradient Descent', type: LearningTaskType.LEARN, minutes: 35, order: 2 },
    { topicSlug: 'neural-networks', title: 'Build a Neural Network from Scratch', type: LearningTaskType.PRACTICE, minutes: 45, order: 3 },
    { topicSlug: 'neural-networks', title: 'Intro to PyTorch/TensorFlow', type: LearningTaskType.LEARN, minutes: 30, order: 4 },
    { topicSlug: 'backend-api-fundamentals', title: 'HTTP Requests, Responses & Status Codes', type: LearningTaskType.LEARN, minutes: 25, order: 1 },
    { topicSlug: 'backend-api-fundamentals', title: 'Designing Resource-Oriented REST APIs', type: LearningTaskType.LEARN, minutes: 30, order: 2 },
    { topicSlug: 'backend-api-fundamentals', title: 'Build and Validate an API Endpoint', type: LearningTaskType.PRACTICE, minutes: 40, order: 3 },
    { topicSlug: 'backend-api-fundamentals', title: 'API Fundamentals Quick Check', type: LearningTaskType.QUIZ_CHECK, minutes: 10, order: 4 },
    { topicSlug: 'backend-sql-data', title: 'Tables, Keys & Relational Modeling', type: LearningTaskType.LEARN, minutes: 25, order: 1 },
    { topicSlug: 'backend-sql-data', title: 'SELECT, JOIN, GROUP BY & Constraints', type: LearningTaskType.LEARN, minutes: 35, order: 2 },
    { topicSlug: 'backend-sql-data', title: 'Model and Query a Small Application Database', type: LearningTaskType.PRACTICE, minutes: 40, order: 3 },
    { topicSlug: 'backend-sql-data', title: 'SQL Fundamentals Quick Check', type: LearningTaskType.QUIZ_CHECK, minutes: 10, order: 4 },
    { topicSlug: 'backend-auth-security', title: 'Password Hashing & Authentication Concepts', type: LearningTaskType.LEARN, minutes: 30, order: 1 },
    { topicSlug: 'backend-auth-security', title: 'Authorization, Sessions & Safe API Boundaries', type: LearningTaskType.LEARN, minutes: 30, order: 2 },
    { topicSlug: 'backend-auth-security', title: 'Threat-Model an Authenticated API', type: LearningTaskType.PRACTICE, minutes: 35, order: 3 },
    { topicSlug: 'backend-auth-security', title: 'Authentication Quick Check', type: LearningTaskType.QUIZ_CHECK, minutes: 10, order: 4 },
    { topicSlug: 'backend-testing-deployment', title: 'Unit, Integration & API Tests', type: LearningTaskType.LEARN, minutes: 30, order: 1 },
    { topicSlug: 'backend-testing-deployment', title: 'Configuration, Containers & Deployment Basics', type: LearningTaskType.LEARN, minutes: 35, order: 2 },
    { topicSlug: 'backend-testing-deployment', title: 'Test and Package a Backend Service', type: LearningTaskType.PRACTICE, minutes: 45, order: 3 },
    { topicSlug: 'backend-testing-deployment', title: 'Testing & Deployment Quick Check', type: LearningTaskType.QUIZ_CHECK, minutes: 10, order: 4 },
  ];

  for (const t of learningTasksData) {
    const topicId = topicMap[t.topicSlug];
    const task = await prisma.learningTask.findFirst({
      where: { topicId, title: t.title },
    });
    const taskData = {
      type: t.type,
      title: t.title,
      estimatedMinutes: t.minutes,
      completionType: t.type === LearningTaskType.QUIZ_CHECK
        ? TaskCompletionType.QUIZ_VERIFIABLE
        : TaskCompletionType.EXTERNAL_MANUAL,
      sequenceOrder: t.order,
    };
    if (task) {
      await prisma.learningTask.update({ where: { id: task.id }, data: taskData });
    } else {
      await prisma.learningTask.create({ data: { topicId, ...taskData } });
    }
  }

  for (const topicSlug of new Set(learningTasksData.map((task) => task.topicSlug))) {
    const topicId = topicMap[topicSlug];
    const resource = await prisma.learningResource.findFirst({
      where: { topicId, url: { not: null } },
      orderBy: [{ qualityScore: 'desc' }, { estimatedMinutes: 'asc' }],
    });
    if (resource) {
      await prisma.learningTask.updateMany({
        where: { topicId, type: LearningTaskType.LEARN },
        data: { learningResourceId: resource.id },
      });
    }
  }

  const resourcesData = [
    { topicSlug: 'python-basics', type: ResourceType.DOCUMENTATION, title: 'Python Official Tutorial', provider: 'python.org', url: 'https://docs.python.org/3/tutorial/', difficulty: 1, minutes: 120 },
    { topicSlug: 'python-basics', type: ResourceType.VIDEO, title: 'Python for Beginners - Full Course', provider: 'freeCodeCamp', url: 'https://www.youtube.com/watch?v=rfscVS0vtbw', difficulty: 1, minutes: 240 },
    { topicSlug: 'python-functions-oop', type: ResourceType.ARTICLE, title: 'Python OOP Tutorial', provider: 'Real Python', url: 'https://realpython.com/python3-object-oriented-programming/', difficulty: 2, minutes: 45 },
    { topicSlug: 'python-numpy-pandas', type: ResourceType.DOCUMENTATION, title: 'NumPy Quickstart', provider: 'NumPy', url: 'https://numpy.org/doc/stable/user/quickstart.html', difficulty: 2, minutes: 60 },
    { topicSlug: 'python-numpy-pandas', type: ResourceType.DOCUMENTATION, title: 'Pandas Getting Started', provider: 'Pandas', url: 'https://pandas.pydata.org/docs/getting_started/intro_tutorials/', difficulty: 2, minutes: 90 },
    { topicSlug: 'linear-algebra', type: ResourceType.VIDEO, title: 'Essence of Linear Algebra', provider: '3Blue1Brown', url: 'https://www.youtube.com/playlist?list=PLZHQObOWTQDPD3MizzM2xVFitgF8hE_ab', difficulty: 2, minutes: 180 },
    { topicSlug: 'probability-statistics', type: ResourceType.COURSE, title: 'Statistics and Probability', provider: 'Khan Academy', url: 'https://www.khanacademy.org/math/statistics-probability', difficulty: 2, minutes: 600 },
    { topicSlug: 'supervised-learning', type: ResourceType.DOCUMENTATION, title: 'Scikit-learn User Guide', provider: 'scikit-learn', url: 'https://scikit-learn.org/stable/user_guide.html', difficulty: 3, minutes: 240 },
    { topicSlug: 'neural-networks', type: ResourceType.BOOK, title: 'Neural Networks and Deep Learning', provider: 'neuralnetworksanddeeplearning.com', url: 'http://neuralnetworksanddeeplearning.com/', difficulty: 3, minutes: 480 },
    { topicSlug: 'neural-networks', type: ResourceType.VIDEO, title: 'Neural Networks from Scratch', provider: 'Sentdex YouTube', url: 'https://www.youtube.com/playlist?list=PLQVvvaa0QuDcjD5BAebEuxus-jeZWBmds', difficulty: 3, minutes: 300 },
    { topicSlug: 'backend-api-fundamentals', type: ResourceType.DOCUMENTATION, title: 'FastAPI Tutorial', provider: 'FastAPI', url: 'https://fastapi.tiangolo.com/tutorial/', difficulty: 2, minutes: 60 },
    { topicSlug: 'backend-api-fundamentals', type: ResourceType.DOCUMENTATION, title: 'Overview of HTTP', provider: 'MDN', url: 'https://developer.mozilla.org/en-US/docs/Web/HTTP/Overview', difficulty: 1, minutes: 20 },
    { topicSlug: 'backend-sql-data', type: ResourceType.DOCUMENTATION, title: 'PostgreSQL Tutorial', provider: 'PostgreSQL', url: 'https://www.postgresql.org/docs/current/tutorial.html', difficulty: 2, minutes: 90 },
    { topicSlug: 'backend-sql-data', type: ResourceType.DOCUMENTATION, title: 'SQL SELECT Tutorial', provider: 'PostgreSQL', url: 'https://www.postgresql.org/docs/current/tutorial-select.html', difficulty: 2, minutes: 35 },
    { topicSlug: 'backend-auth-security', type: ResourceType.ARTICLE, title: 'Authentication Cheat Sheet', provider: 'OWASP', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html', difficulty: 3, minutes: 30 },
    { topicSlug: 'backend-auth-security', type: ResourceType.ARTICLE, title: 'Authorization Cheat Sheet', provider: 'OWASP', url: 'https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html', difficulty: 3, minutes: 25 },
    { topicSlug: 'backend-testing-deployment', type: ResourceType.DOCUMENTATION, title: 'Get Started with pytest', provider: 'pytest', url: 'https://docs.pytest.org/en/stable/getting-started.html', difficulty: 2, minutes: 25 },
    { topicSlug: 'backend-testing-deployment', type: ResourceType.DOCUMENTATION, title: 'Docker Get Started', provider: 'Docker', url: 'https://docs.docker.com/get-started/', difficulty: 2, minutes: 40 },
  ];

  for (const r of resourcesData) {
    const topicId = topicMap[r.topicSlug];
    const existing = await prisma.learningResource.findFirst({
      where: { topicId, title: r.title },
    });
    const resourceData = {
      type: r.type,
      provider: r.provider,
      url: r.url,
      difficulty: r.difficulty,
      estimatedMinutes: r.minutes,
      qualityScore: 0.9,
      lastVerifiedAt: new Date(),
    };
    if (existing) {
      await prisma.learningResource.update({
        where: { id: existing.id },
        data: resourceData,
      });
    } else {
      await prisma.learningResource.create({
        data: {
          topicId,
          title: r.title,
          ...resourceData,
        },
      });
    }
  }

  const examQuestionsData = [
    { topicSlug: 'python-basics', difficulty: 1, questionText: 'What is the output of: print(type([]))?', options: { A: "<class 'list'>", B: "<class 'array'>", C: "<class 'tuple'>", D: "<class 'set'>" }, correctOption: 'A' },
    { topicSlug: 'python-basics', difficulty: 2, questionText: 'Which of the following correctly creates a dictionary in Python?', options: { A: 'dict = [1: "a", 2: "b"]', B: 'dict = {1: "a", 2: "b"}', C: 'dict = (1: "a", 2: "b")', D: 'dict = <1: "a", 2: "b">' }, correctOption: 'B' },
    { topicSlug: 'python-basics', difficulty: 1, questionText: 'What does the len() function return for the string "Hello"?', options: { A: '4', B: '5', C: '6', D: 'TypeError' }, correctOption: 'B' },
    { topicSlug: 'python-basics', difficulty: 2, questionText: 'Which loop is best for iterating over a list in Python?', options: { A: 'while loop', B: 'do-while loop', C: 'for-in loop', D: 'repeat-until loop' }, correctOption: 'C' },
    { topicSlug: 'python-basics', difficulty: 3, questionText: 'What is the result of: [x**2 for x in range(4)]?', options: { A: '[0, 1, 4, 9]', B: '[1, 4, 9, 16]', C: '[0, 1, 2, 3]', D: '[1, 2, 3, 4]' }, correctOption: 'A' },
    { topicSlug: 'python-functions-oop', difficulty: 2, questionText: 'What does the "self" parameter represent in a Python class method?', options: { A: 'The class itself', B: 'The current instance of the class', C: 'A static variable', D: 'The parent class' }, correctOption: 'B' },
    { topicSlug: 'python-functions-oop', difficulty: 2, questionText: 'Which keyword is used to inherit from a parent class in Python?', options: { A: 'extends', B: 'implements', C: 'inherits', D: 'The parent class name is passed to the child class definition' }, correctOption: 'D' },
    { topicSlug: 'python-functions-oop', difficulty: 3, questionText: 'What is the output of a function with no return statement?', options: { A: '0', B: 'None', C: 'null', D: 'Error' }, correctOption: 'B' },
    { topicSlug: 'python-functions-oop', difficulty: 3, questionText: 'What is a decorator in Python?', options: { A: 'A type of loop', B: 'A function that modifies another function', C: 'A class attribute', D: 'A data structure' }, correctOption: 'B' },
    { topicSlug: 'python-functions-oop', difficulty: 4, questionText: 'What is the purpose of __init__ in a Python class?', options: { A: 'To destroy the object', B: 'To initialize object attributes when an instance is created', C: 'To define class-level methods', D: 'To import modules' }, correctOption: 'B' },
    { topicSlug: 'linear-algebra', difficulty: 2, questionText: 'What is the result of multiplying a 3x2 matrix by a 2x4 matrix?', options: { A: '2x4 matrix', B: '3x4 matrix', C: '3x2 matrix', D: 'Not possible' }, correctOption: 'B' },
    { topicSlug: 'linear-algebra', difficulty: 2, questionText: 'What does the dot product of two vectors measure?', options: { A: 'Their cross product', B: 'Their projection / similarity', C: 'Their sum', D: 'Their determinant' }, correctOption: 'B' },
    { topicSlug: 'linear-algebra', difficulty: 3, questionText: 'An eigenvalue of a matrix A is a scalar λ such that:', options: { A: 'Av = λ + v', B: 'Av = λv', C: 'Av = v/λ', D: 'A = λI' }, correctOption: 'B' },
    { topicSlug: 'linear-algebra', difficulty: 3, questionText: 'What does it mean for a matrix to be singular?', options: { A: 'It has only one row', B: 'Its determinant is zero / it has no inverse', C: 'It is a square matrix', D: 'All its entries are 1' }, correctOption: 'B' },
    { topicSlug: 'linear-algebra', difficulty: 4, questionText: 'PCA (Principal Component Analysis) primarily relies on which linear algebra concept?', options: { A: 'Matrix addition', B: 'Eigendecomposition', C: 'Gaussian elimination', D: 'LU decomposition' }, correctOption: 'B' },
    { topicSlug: 'probability-statistics', difficulty: 1, questionText: 'What is the expected value (mean) of rolling a fair 6-sided die?', options: { A: '2.5', B: '3.5', C: '4.0', D: '3.0' }, correctOption: 'B' },
    { topicSlug: 'probability-statistics', difficulty: 2, questionText: 'Which statement about the normal distribution is TRUE?', options: { A: 'It is always skewed right', B: 'Mean = Median = Mode', C: 'It has a bounded support', D: 'It is discrete' }, correctOption: 'B' },
    { topicSlug: 'probability-statistics', difficulty: 3, questionText: 'In hypothesis testing, a p-value of 0.03 means:', options: { A: 'There is a 3% chance the hypothesis is true', B: 'If the null hypothesis were true, we would see results this extreme 3% of the time', C: 'The experiment has 97% accuracy', D: 'We reject the alternative hypothesis' }, correctOption: 'B' },
    { topicSlug: 'probability-statistics', difficulty: 3, questionText: 'What does variance measure?', options: { A: 'The average value', B: 'The spread of data around the mean', C: 'The most frequent value', D: 'The middle value' }, correctOption: 'B' },
    { topicSlug: 'probability-statistics', difficulty: 4, questionText: 'Bayes\' theorem relates:', options: { A: 'Mean and variance', B: 'Prior probability, likelihood, and posterior probability', C: 'Type I and Type II errors', D: 'Correlation and causation' }, correctOption: 'B' },
    { topicSlug: 'supervised-learning', difficulty: 1, questionText: 'Supervised learning requires:', options: { A: 'Only input data', B: 'Labeled input-output pairs', C: 'Unlabeled data clusters', D: 'A reward signal' }, correctOption: 'B' },
    { topicSlug: 'supervised-learning', difficulty: 2, questionText: 'Which algorithm is appropriate for binary classification?', options: { A: 'K-means', B: 'Logistic Regression', C: 'PCA', D: 'DBSCAN' }, correctOption: 'B' },
    { topicSlug: 'supervised-learning', difficulty: 3, questionText: 'Overfitting occurs when a model:', options: { A: 'Performs well on training and test data', B: 'Performs well on training but poorly on unseen data', C: 'Has too few parameters', D: 'Underfits the training data' }, correctOption: 'B' },
    { topicSlug: 'supervised-learning', difficulty: 3, questionText: 'The bias-variance tradeoff refers to:', options: { A: 'Balancing training speed and accuracy', B: 'The tension between model simplicity (high bias) and flexibility (high variance)', C: 'Choosing between classification and regression', D: 'Selecting the right learning rate' }, correctOption: 'B' },
    { topicSlug: 'supervised-learning', difficulty: 4, questionText: 'What does regularization do in machine learning?', options: { A: 'Speeds up training', B: 'Penalizes model complexity to prevent overfitting', C: 'Increases model accuracy on training data', D: 'Normalizes the input features' }, correctOption: 'B' },
    { topicSlug: 'neural-networks', difficulty: 2, questionText: 'What is the purpose of an activation function in a neural network?', options: { A: 'To initialize weights', B: 'To introduce non-linearity', C: 'To normalize the input', D: 'To define the loss function' }, correctOption: 'B' },
    { topicSlug: 'neural-networks', difficulty: 3, questionText: 'Backpropagation computes:', options: { A: 'Forward pass outputs', B: 'Gradients of the loss with respect to weights', C: 'The learning rate', D: 'The number of layers needed' }, correctOption: 'B' },
    { topicSlug: 'neural-networks', difficulty: 3, questionText: 'Which problem does the vanishing gradient primarily affect?', options: { A: 'Shallow networks', B: 'Deep networks with many layers', C: 'Convolutional networks only', D: 'Linear models' }, correctOption: 'B' },
    { topicSlug: 'neural-networks', difficulty: 4, questionText: 'What does dropout do during training?', options: { A: 'Removes low-value neurons permanently', B: 'Randomly deactivates neurons to reduce overfitting', C: 'Increases learning rate', D: 'Adds more layers' }, correctOption: 'B' },
    { topicSlug: 'neural-networks', difficulty: 4, questionText: 'Which optimizer is known for adapting learning rates per parameter?', options: { A: 'SGD', B: 'Adam', C: 'Batch Gradient Descent', D: 'Perceptron Rule' }, correctOption: 'B' },
    { topicSlug: 'data-cleaning-eda', difficulty: 1, questionText: 'What is the first step in Exploratory Data Analysis (EDA)?', options: { A: 'Build a machine learning model', B: 'Understand the data distribution and identify missing values', C: 'Deploy the solution', D: 'Tune hyperparameters' }, correctOption: 'B' },
    { topicSlug: 'data-cleaning-eda', difficulty: 2, questionText: 'Imputation refers to:', options: { A: 'Removing all rows with missing data', B: 'Filling in missing values with estimated values', C: 'Feature scaling', D: 'Splitting data into train/test' }, correctOption: 'B' },
    { topicSlug: 'model-evaluation', difficulty: 2, questionText: 'Which metric is most appropriate for an imbalanced classification dataset?', options: { A: 'Accuracy', B: 'F1 Score or AUC-ROC', C: 'R-squared', D: 'Mean Squared Error' }, correctOption: 'B' },
    { topicSlug: 'model-evaluation', difficulty: 3, questionText: 'K-fold cross-validation is used to:', options: { A: 'Increase training data', B: 'Get a reliable estimate of model performance on unseen data', C: 'Speed up training', D: 'Remove outliers' }, correctOption: 'B' },
    { topicSlug: 'unsupervised-learning', difficulty: 2, questionText: 'K-means clustering requires you to specify:', options: { A: 'The labels for each point', B: 'The number of clusters K in advance', C: 'The learning rate', D: 'The activation function' }, correctOption: 'B' },
    { topicSlug: 'feature-engineering', difficulty: 2, questionText: 'One-hot encoding is used to:', options: { A: 'Reduce dimensionality', B: 'Convert categorical variables to binary columns', C: 'Normalize numerical features', D: 'Remove correlated features' }, correctOption: 'B' },
    { topicSlug: 'python-basics', difficulty: 2, questionText: 'What does dict.get("missing") return when the key is absent and no default is given?', options: { A: '0', B: 'False', C: 'None', D: 'KeyError' }, correctOption: 'C' },
    { topicSlug: 'python-basics', difficulty: 2, questionText: 'Which values are produced by list(range(2, 5))?', options: { A: '[2, 3, 4]', B: '[2, 3, 4, 5]', C: '[1, 2, 3, 4]', D: '[3, 4, 5]' }, correctOption: 'A' },
    { topicSlug: 'python-basics', difficulty: 3, questionText: 'What is the main purpose of a return statement in a function?', options: { A: 'Repeat the function', B: 'Send a result back to the caller', C: 'Print a value automatically', D: 'Import a module' }, correctOption: 'B' },
    { topicSlug: 'python-basics', difficulty: 3, questionText: 'After b = a for a list, what happens if b.append(4) is called?', options: { A: 'Only b changes because lists are copied', B: 'Both names refer to the changed list', C: 'Python raises an error', D: 'a becomes a tuple' }, correctOption: 'B' },
    { topicSlug: 'python-basics', difficulty: 2, questionText: 'What does a with statement commonly ensure when working with a file?', options: { A: 'The file is closed when the block exits', B: 'The file is copied to memory', C: 'The file becomes read-only', D: 'The file is deleted' }, correctOption: 'A' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 1, questionText: 'Which HTTP status code commonly indicates that a resource was created successfully?', options: { A: '200', B: '201', C: '301', D: '404' }, correctOption: 'B' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'Which status code indicates that authentication is required or invalid?', options: { A: '401', B: '403', C: '404', D: '409' }, correctOption: 'A' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'An authenticated caller lacks permission for an operation. Which response is appropriate?', options: { A: '201', B: '301', C: '403', D: '500' }, correctOption: 'C' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'Which HTTP method is designed to replace a resource and is idempotent?', options: { A: 'POST', B: 'PUT', C: 'CONNECT', D: 'TRACE' }, correctOption: 'B' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 1, questionText: 'Which statement best describes a safe HTTP GET request?', options: { A: 'It retrieves data without intending to change server state', B: 'It always creates a resource', C: 'It must include a request body', D: 'It deletes the selected resource' }, correctOption: 'A' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'What does the Content-Type request header describe?', options: { A: 'The response status code', B: 'The media type of the request body', C: 'The API hostname', D: 'The authenticated user role' }, correctOption: 'B' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'Which mechanism is commonly used to request a page of API results?', options: { A: 'Pagination query parameters', B: 'A different DNS server', C: 'A cookie path', D: 'An HTTP status phrase' }, correctOption: 'A' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 1, questionText: 'Which response code commonly means that the requested resource does not exist?', options: { A: '202', B: '204', C: '404', D: '503' }, correctOption: 'C' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'Which response code is commonly used for a syntactically invalid or invalidly parameterized client request?', options: { A: '400', B: '201', C: '304', D: '502' }, correctOption: 'A' },
    { topicSlug: 'backend-api-fundamentals', difficulty: 2, questionText: 'What does it mean that HTTP is stateless?', options: { A: 'Each request is interpreted independently unless the application adds state', B: 'Servers cannot store data', C: 'Requests cannot use authentication', D: 'Responses cannot contain JSON' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 1, questionText: 'What is a primary key used for?', options: { A: 'Uniquely identifying each row in a table', B: 'Encrypting a database backup', C: 'Sorting every query automatically', D: 'Joining unrelated databases' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 2, questionText: 'What does a foreign key represent?', options: { A: 'A relationship referencing a key in another table', B: 'A column that is never indexed', C: 'A password for the database', D: 'A temporary table name' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 1, questionText: 'Which join returns rows with matching values in both tables?', options: { A: 'CROSS JOIN', B: 'INNER JOIN', C: 'FULL JOIN only', D: 'NATURAL SORT' }, correctOption: 'B' },
    { topicSlug: 'backend-sql-data', difficulty: 2, questionText: 'What does a LEFT JOIN retain when no matching right-side row exists?', options: { A: 'The left-side row with NULL right-side columns', B: 'No rows from either table', C: 'Only the right-side row', D: 'A database error' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 2, questionText: 'What is the purpose of GROUP BY?', options: { A: 'Group rows so aggregate functions can be computed per group', B: 'Rename a database', C: 'Remove all duplicate tables', D: 'Encrypt grouped records' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 2, questionText: 'Which clause filters rows before grouping and aggregation?', options: { A: 'HAVING', B: 'WHERE', C: 'ORDER BY', D: 'RETURNING' }, correctOption: 'B' },
    { topicSlug: 'backend-sql-data', difficulty: 2, questionText: 'Which clause filters groups after aggregate values are computed?', options: { A: 'WHERE', B: 'HAVING', C: 'FROM', D: 'LIMIT' }, correctOption: 'B' },
    { topicSlug: 'backend-sql-data', difficulty: 3, questionText: 'How do parameterized queries help protect database access?', options: { A: 'They separate values from SQL syntax to reduce injection risk', B: 'They make every query public', C: 'They disable database constraints', D: 'They remove the need for authorization' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 3, questionText: 'What does atomicity in a database transaction mean?', options: { A: 'All transaction changes happen or none do', B: 'Every query is run twice', C: 'Tables cannot contain NULL', D: 'Indexes update only at startup' }, correctOption: 'A' },
    { topicSlug: 'backend-sql-data', difficulty: 3, questionText: 'What is a common trade-off of adding an index?', options: { A: 'Faster some reads at the cost of storage and write overhead', B: 'All writes become free', C: 'Rows lose their primary keys', D: 'Queries no longer need permissions' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 1, questionText: 'How should a backend store user passwords?', options: { A: 'As plaintext', B: 'Encrypted with a shared hard-coded key', C: 'As a salted hash from a password-hashing algorithm', D: 'In a browser cookie' }, correctOption: 'C' },
    { topicSlug: 'backend-auth-security', difficulty: 1, questionText: 'Authentication answers which question?', options: { A: 'What actions may this user take?', B: 'Who is this user?', C: 'Which database is fastest?', D: 'How many rows exist?' }, correctOption: 'B' },
    { topicSlug: 'backend-auth-security', difficulty: 1, questionText: 'Authorization primarily determines:', options: { A: 'Whether a credential is syntactically valid', B: 'Which operations an authenticated identity may perform', C: 'Whether a server is online', D: 'How a password is hashed' }, correctOption: 'B' },
    { topicSlug: 'backend-auth-security', difficulty: 2, questionText: 'What does the principle of least privilege recommend?', options: { A: 'Give each identity only the permissions it needs', B: 'Give every user administrator access', C: 'Disable audit logs', D: 'Share one account across a team' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 2, questionText: 'What does the HttpOnly cookie attribute do?', options: { A: 'Prevents browser JavaScript from reading that cookie', B: 'Encrypts the database', C: 'Blocks all HTTP requests', D: 'Makes a cookie public' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 3, questionText: 'What is a CSRF token used to help verify?', options: { A: 'That a state-changing request originated from the intended site context', B: 'That a password is long enough', C: 'That a database index exists', D: 'That a resource URL is live' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 2, questionText: 'Why rate-limit login attempts?', options: { A: 'To reduce automated password guessing', B: 'To make valid users unable to sign in', C: 'To remove password hashing', D: 'To cache credentials in the browser' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 2, questionText: 'What is multi-factor authentication?', options: { A: 'Using more than one independent type of proof of identity', B: 'Using the same password twice', C: 'Creating multiple database rows', D: 'Signing in from two browsers' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 3, questionText: 'What should an application do when a server-side session is revoked?', options: { A: 'Reject subsequent requests using that session', B: 'Continue accepting it indefinitely', C: 'Return the password in the response', D: 'Disable every user account' }, correctOption: 'A' },
    { topicSlug: 'backend-auth-security', difficulty: 2, questionText: 'Which source should determine a user role for an authorization decision?', options: { A: 'A client-submitted role field', B: 'A trusted server-side identity record or verified token claim', C: 'A query-string parameter', D: 'A hidden HTML input' }, correctOption: 'B' },
    { topicSlug: 'backend-testing-deployment', difficulty: 1, questionText: 'What does a unit test usually focus on?', options: { A: 'A small unit of behavior in isolation', B: 'Every production service at once', C: 'Only browser styling', D: 'A network cable' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'What does an integration test primarily verify?', options: { A: 'Interactions between connected components', B: 'Only spelling in comments', C: 'The color of a button', D: 'That source code has no functions' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 1, questionText: 'In Arrange-Act-Assert, what does Act mean?', options: { A: 'Set up test data', B: 'Run the behavior being tested', C: 'Check the expected result', D: 'Delete the test suite' }, correctOption: 'B' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'Why might a test replace an external service with a mock?', options: { A: 'To make the test isolated and predictable', B: 'To bypass all assertions', C: 'To change production credentials', D: 'To hide test failures' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'What is a safe way to test a database schema migration?', options: { A: 'Apply it to a disposable or dedicated test database', B: 'Run it against a shared production database first', C: 'Delete the migration history', D: 'Skip validation' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'Where should production credentials be supplied to an application?', options: { A: 'Committed source code', B: 'A public frontend bundle', C: 'A protected deployment secret/configuration store', D: 'A URL query parameter' }, correctOption: 'C' },
    { topicSlug: 'backend-testing-deployment', difficulty: 1, questionText: 'What is a container image commonly used to package?', options: { A: 'An application and its runtime dependencies', B: 'Only the user database password', C: 'A browser session cookie', D: 'An HTTP status code' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'What does a service health check help an orchestrator determine?', options: { A: 'Whether the service is responding as expected', B: 'Whether a user passed an exam', C: 'Whether source code is copyrighted', D: 'Whether a query is parameterized' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'Why should automated CI tests be repeatable?', options: { A: 'To make failures reproducible and trustworthy', B: 'To force every test to pass', C: 'To eliminate code review', D: 'To skip dependency installation' }, correctOption: 'A' },
    { topicSlug: 'backend-testing-deployment', difficulty: 2, questionText: 'Which information should application logs avoid recording?', options: { A: 'Passwords, private tokens, and API keys', B: 'A request correlation ID', C: 'A non-sensitive event type', D: 'A response duration' }, correctOption: 'A' },
  ];

  const questionsPath = process.env.QUESTION_POOL_PATH
    || path.join(process.cwd(), 'prisma', 'question-pool.json');
  
  const questionPool = examQuestionsData.map((q, i) => ({
    id: `pool-${i}`,
    topicId: topicMap[q.topicSlug],
    topicSlug: q.topicSlug,
    difficulty: q.difficulty,
    questionText: q.questionText,
    options: q.options,
    correctOption: q.correctOption,
  }));
  
  fs.writeFileSync(questionsPath, JSON.stringify(questionPool, null, 2));
  console.log(`Written ${questionPool.length} questions to question-pool.json`);

  const existingCapstone = await prisma.project.findFirst({
    where: { targetRoleId: mlRole.id, title: 'End-to-End Machine Learning Capstone' },
  });
  const capstoneData = {
    targetRoleId: mlRole.id,
    topicId: topicMap['capstone-ml'],
    title: 'End-to-End Machine Learning Capstone',
    description: 'Build, evaluate, document, and deploy a machine learning model around a real dataset. Submit a repository link, a live demo if available, and implementation notes.',
    estimatedHours: 40,
    submissionType: 'github_link',
  };
  if (existingCapstone) {
    await prisma.project.update({
      where: { id: existingCapstone.id },
      data: capstoneData,
    });
  } else {
    await prisma.project.create({ data: capstoneData });
  }

  const backendProject = await prisma.project.findFirst({
    where: { targetRoleId: backendRole.id, title: 'Production-Ready Task API' },
  });
  const backendProjectData = {
    targetRoleId: backendRole.id,
    topicId: topicMap['backend-testing-deployment'],
    title: 'Production-Ready Task API',
    description: 'Build a documented REST API for a task manager with relational persistence, authentication, input validation, automated tests, and a reproducible deployment setup. Submit a repository link and explain the security and data-model decisions.',
    estimatedHours: 20,
    submissionType: 'github_link',
  };
  if (backendProject) {
    await prisma.project.update({
      where: { id: backendProject.id },
      data: backendProjectData,
    });
  } else {
    await prisma.project.create({ data: backendProjectData });
  }

  const badges = [
    { name: 'First Steps', description: 'Completed your first assessment', icon: '🎯', criteriaType: 'DIAGNOSTIC_COMPLETED' },
    { name: 'Roadmap Ready', description: 'Generated your personalized learning roadmap', icon: '🗺️', criteriaType: 'ROADMAP_GENERATED' },
    { name: 'Topic Master', description: 'Mastered your first topic', icon: '⭐', criteriaType: 'FIRST_TOPIC_MASTERED' },
    { name: '7 Day Learner', description: 'Maintained a 7-day learning streak', icon: '🔥', criteriaType: 'STREAK_7' },
    { name: '30 Day Learner', description: 'Maintained a 30-day learning streak', icon: '🏆', criteriaType: 'STREAK_30' },
    { name: 'Assessment Ace', description: 'Scored 90%+ on a mastery assessment first try', icon: '🧠', criteriaType: 'PERFECT_MASTERY' },
    { name: 'Project Completer', description: 'Submitted and passed a project', icon: '📁', criteriaType: 'PROJECT_APPROVED' },
    { name: 'ML Engineer', description: 'Completed the ML Engineer learning path', icon: '🤖', criteriaType: 'GOAL_MASTERY_ML_ENGINEER' },
    { name: 'Backend Builder', description: 'Completed the Backend Developer learning path', icon: '⚙️', criteriaType: 'GOAL_MASTERY_BACKEND_DEV' },
  ];
  
  for (const b of badges) {
    const badge = await prisma.badge.findFirst({
      where: { criteriaType: b.criteriaType },
    });
    if (badge) {
      await prisma.badge.update({ where: { id: badge.id }, data: b });
    } else {
      await prisma.badge.create({ data: b });
    }
  }

  console.log('✅ Seeding complete!');
}

main()
  .catch((error: unknown) => {
    console.error('Database seed failed:', error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
