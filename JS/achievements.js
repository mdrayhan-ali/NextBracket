document.addEventListener('DOMContentLoaded', () => {
  const loadingState = document.getElementById('loadingState');
  const errorState = document.getElementById('errorState');
  const badgesGrid = document.getElementById('badgesGrid');

  // Helper to show errors
  const showError = (msg) => {
    errorState.textContent = msg;
    errorState.classList.remove('hidden');
    loadingState.classList.add('hidden');
    badgesGrid.classList.add('hidden');
  };

  const loadAchievements = async () => {
    try {
      // Fetch all badges and user's earned badges in parallel
      const [allRes, myRes] = await Promise.all([
        api.get('/v1/achievements'),
        api.get('/v1/achievements/my')
      ]);

      const allAchievements = Array.isArray(allRes) ? allRes : allRes?.data || [];
      const myAchievements = Array.isArray(myRes) ? myRes : myRes?.data || [];

      // Create a map of earned achievements for easy lookup
      // Assuming myAchievements contains objects with { achievementId, earnedAt }
      const earnedMap = {};
      myAchievements.forEach(a => {
        const id = a.badgeId || a.badge?.id || a.achievementId;
        if (id) {
          earnedMap[id] = a.earnedAt || true;
        }
      });

      renderBadges(allAchievements, earnedMap);

    } catch (err) {
      console.error('Error loading achievements:', err);
      showError('Failed to load achievements. Please try again later.');
    }
  };

  const renderBadges = (allAchievements, earnedMap) => {
    loadingState.classList.add('hidden');
    badgesGrid.classList.remove('hidden');

    if (allAchievements.length === 0) {
      const emptyState = document.createElement('div');
      emptyState.className = 'empty-state';
      emptyState.style.gridColumn = '1 / -1';
      const icon = document.createElement('i');
      icon.className = 'fa-solid fa-trophy mb-1';
      icon.setAttribute('aria-hidden', 'true');
      const heading = document.createElement('h3');
      heading.textContent = 'No achievements available';
      const description = document.createElement('p');
      description.className = 'text-muted';
      description.textContent = 'More achievements are coming soon!';
      emptyState.append(icon, heading, description);
      badgesGrid.replaceChildren(emptyState);
      return;
    }

    badgesGrid.replaceChildren();
    
    allAchievements.forEach(badge => {
      const id = badge.id;
      const isEarned = !!earnedMap[id];
      const earnedAt = typeof earnedMap[id] === 'string' ? new Date(earnedMap[id]) : null;
      const earnedDate = earnedAt && !Number.isNaN(earnedAt.getTime())
        ? earnedAt.toLocaleDateString()
        : null;
      
      const card = document.createElement('div');
      card.className = `badge-card ${isEarned ? 'earned' : 'unearned'}`;
      
      const iconClass = badge.icon || 'fa-solid fa-award';
      const iconContainer = document.createElement('div');
      iconContainer.className = 'badge-icon';
      const icon = document.createElement('i');
      icon.className = iconClass;
      icon.setAttribute('aria-hidden', 'true');
      iconContainer.append(icon);

      const title = document.createElement('div');
      title.className = 'badge-title';
      title.textContent = badge.name || 'Unknown Badge';
      const description = document.createElement('div');
      description.className = 'badge-desc';
      description.textContent = badge.description || '';
      const date = document.createElement('div');
      date.className = 'badge-date';
      date.textContent = isEarned
        ? (earnedDate ? `Earned on ${earnedDate}` : 'Earned')
        : 'Not Earned';

      card.append(iconContainer, title, description, date);
      badgesGrid.append(card);
    });
  };

  // Mobile menu handling
  const mobileMenuBtn = document.getElementById('mobileMenuBtn');
  const sidebar = document.getElementById('sidebar');
  if (mobileMenuBtn && sidebar) {
    mobileMenuBtn.addEventListener('click', () => {
      sidebar.classList.toggle('active');
    });
  }

  // Init
  loadAchievements();
});
