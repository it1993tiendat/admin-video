window.AppLayout = {
  async init(activePage) {
    const token = AppApi.getToken();
    if (!token) {
      window.location.href = 'login.html';
      return null;
    }

    try {
      const { user } = await AppApi.request('/api/auth/me');
      AppApi.setSession(token, user);

      // Update sidebar role-based navigation
      const navPermissions = document.getElementById('nav-permissions');
      if (navPermissions) {
        if (user.role === 'ADMIN') {
          navPermissions.style.display = 'flex';
        } else {
          navPermissions.remove();
        }
      }

      // Highlight active menu item
      document.querySelectorAll('.nav-link').forEach((link) => {
        if (link.dataset.page === activePage) {
          link.classList.add('active');
        }
      });

      // Render user pill in topbar
      const avatarEl = document.getElementById('topbar-avatar');
      const nameEl = document.getElementById('topbar-username');
      const roleEl = document.getElementById('topbar-role');
      if (avatarEl) avatarEl.textContent = (user.username || 'U').slice(0, 1).toUpperCase();
      if (nameEl) nameEl.textContent = user.username;
      if (roleEl) {
        roleEl.textContent = user.role;
        roleEl.className = `badge ${user.role === 'ADMIN' ? 'badge-admin' : 'badge-user'}`;
      }

      // Logout button
      const logoutBtn = document.getElementById('btn-logout');
      if (logoutBtn) {
        logoutBtn.addEventListener('click', async () => {
          try {
            await AppApi.request('/api/auth/logout', { method: 'POST' });
          } catch {}
          AppApi.clearSession();
          window.location.href = 'login.html';
        });
      }

      return user;
    } catch (err) {
      AppApi.clearSession();
      window.location.href = 'login.html';
      return null;
    }
  }
};
