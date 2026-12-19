(function () {
  const alertEl = document.getElementById('auth-alert');

  function showAlert(msg, type = 'error') {
    if (!alertEl) return;
    alertEl.textContent = msg;
    alertEl.className = `alert alert-${type} show`;
  }

  // LOGIN PAGE
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    const fillAdmin = document.getElementById('fill-admin');
    const fillUser = document.getElementById('fill-user');
    if (fillAdmin) {
      fillAdmin.addEventListener('click', () => {
        document.getElementById('identifier').value = 'admin1';
        document.getElementById('password').value = '123456';
      });
    }
    if (fillUser) {
      fillUser.addEventListener('click', () => {
        document.getElementById('identifier').value = 'user1';
        document.getElementById('password').value = '123456';
      });
    }

    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const identifier = document.getElementById('identifier').value.trim();
      const password = document.getElementById('password').value;
      const btn = document.getElementById('submit-btn');
      btn.disabled = true;
      try {
        const res = await AppApi.request('/api/auth/login', {
          method: 'POST',
          body: { identifier, password }
        });
        AppApi.setSession(res.token, res.user);
        window.location.href = 'index.html';
      } catch (err) {
        showAlert(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // REGISTER PAGE
  const registerForm = document.getElementById('register-form');
  if (registerForm) {
    registerForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('username').value.trim();
      const email = document.getElementById('email').value.trim();
      const password = document.getElementById('password').value;
      const confirmPassword = document.getElementById('confirmPassword').value;

      if (password !== confirmPassword) {
        showAlert('Mật khẩu xác nhận không khớp.', 'error');
        return;
      }

      const btn = document.getElementById('submit-btn');
      btn.disabled = true;
      try {
        const res = await AppApi.request('/api/auth/register', {
          method: 'POST',
          body: { username, email, password }
        });
        AppApi.setSession(res.token, res.user);
        showAlert('Đăng ký thành công! Đang chuyển hướng...', 'success');
        setTimeout(() => {
          window.location.href = 'index.html';
        }, 700);
      } catch (err) {
        showAlert(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }

  // FORGOT PASSWORD PAGE
  const forgotForm = document.getElementById('forgot-form');
  const resetForm = document.getElementById('reset-form');
  if (forgotForm && resetForm) {
    let targetEmail = '';

    forgotForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      targetEmail = document.getElementById('email').value.trim();
      const btn = document.getElementById('forgot-btn');
      btn.disabled = true;
      try {
        const res = await AppApi.request('/api/auth/forgot-password', {
          method: 'POST',
          body: { email: targetEmail }
        });
        showAlert(`${res.message} Mã demo: ${res.demoResetCode}`, 'info');
        document.getElementById('reset-token').value = res.demoResetCode;
        resetForm.style.display = 'block';
      } catch (err) {
        showAlert(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });

    resetForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const token = document.getElementById('reset-token').value.trim();
      const newPassword = document.getElementById('new-password').value;
      const btn = document.getElementById('reset-btn');
      btn.disabled = true;
      try {
        const res = await AppApi.request('/api/auth/reset-password', {
          method: 'POST',
          body: { email: targetEmail, token, newPassword }
        });
        showAlert(res.message, 'success');
        resetForm.style.display = 'none';
      } catch (err) {
        showAlert(err.message, 'error');
      } finally {
        btn.disabled = false;
      }
    });
  }
})();
