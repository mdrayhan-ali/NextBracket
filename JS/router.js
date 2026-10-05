// Router - handles auth guards, navigation, and page redirects

const PROTECTED_PAGES = [
  'dashboard.html', 'goal.html', 'goal-overview.html', 'assessment.html',
  'result.html', 'roadmap.html', 'learning.html', 'profile.html',
  'achievements.html', 'certificate.html', 'coding.html', 'project.html',
];
const AUTH_PAGES = ['login.html', 'signup.html'];

function getCurrentPage() {
  const path = window.location.pathname;
  const page = path.split('/').pop() || '';
  return page;
}

async function hasSession() {
  try {
    await api.get('/v1/auth/session');
    return true;
  } catch (error) {
    if (error.status === 401) return false;
    throw error;
  }
}

async function guardCurrentPage() {
  const page = getCurrentPage();
  try {
    const authenticated = await hasSession();
    if (PROTECTED_PAGES.includes(page) && !authenticated) {
      window.location.replace('login.html');
    } else if (AUTH_PAGES.includes(page) && authenticated) {
      window.location.href = 'dashboard.html';
    }
  } catch (error) {
    console.error('Unable to check your session:', error);
    window.alert('Could not connect to NextBracket. Please try again when your connection is available.');
  }
}

// Navigation helper
function navigateTo(page, params = {}) {
  const query = Object.keys(params).length 
    ? '?' + new URLSearchParams(params).toString() 
    : '';
  window.location.href = page + query;
}

// Get query parameter
function getQueryParam(name) {
  return new URLSearchParams(window.location.search).get(name);
}

// Run auth guard on page load
document.addEventListener('DOMContentLoaded', () => {
  void guardCurrentPage();
  document.querySelectorAll('.logout-link').forEach((link) => {
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      try {
        await api.post('/v1/auth/logout', {});
        window.location.href = 'login.html';
      } catch (error) {
        console.error('Logout failed:', error);
        window.alert(error.message || 'Could not log out. Please try again.');
      }
    });
  });
});
