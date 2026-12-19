(async function () {
  const currentUser = await AppLayout.init('permissions');
  if (!currentUser) return;

  // Enforce ADMIN-only access on frontend as well (backend also enforces 403)
  if (currentUser.role !== 'ADMIN') {
    const content = document.getElementById('permissions-content');
    content.innerHTML = `
      <div class="card" style="text-align: center; padding: 48px 24px;">
        <h3 style="margin-bottom: 8px; color: var(--danger);">403 — Không có quyền truy cập</h3>
        <p style="color: var(--text-muted); margin-bottom: 20px;">
          Tài khoản <strong>${currentUser.username}</strong> (role <strong>${currentUser.role}</strong>) không được phép truy cập trang Phân Quyền.
        </p>
        <a class="btn btn-primary" href="index.html">Quay lại Dashboard</a>
      </div>
    `;
    return;
  }

  const tbody = document.getElementById('users-tbody');
  let users = [];

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  async function loadUsers() {
    const res = await AppApi.request('/api/users');
    users = res.users || [];

    const adminCount = users.filter((u) => u.role === 'ADMIN').length;
    const userCount = users.filter((u) => u.role === 'USER').length;
    document.getElementById('stat-total-users').textContent = users.length;
    document.getElementById('stat-admin-count').textContent = adminCount;
    document.getElementById('stat-user-count').textContent = userCount;

    tbody.innerHTML = users
      .map((u) => {
        const isSelf = u.id === currentUser.id;
        const badgeClass = u.role === 'ADMIN' ? 'badge-admin' : 'badge-user';
        return `
          <tr>
            <td><strong>#${u.id}</strong></td>
            <td>
              <strong>${escapeHtml(u.username)}</strong>
              ${isSelf ? '<span class="badge badge-neutral" style="margin-left: 6px;">Bạn</span>' : ''}
            </td>
            <td>${escapeHtml(u.email)}</td>
            <td><span class="badge ${badgeClass}">${u.role}</span></td>
            <td>
              <div class="action-group">
                <select class="form-select" data-user-id="${u.id}" ${isSelf ? 'disabled' : ''} style="max-width: 130px; padding: 6px 10px;">
                  <option value="USER" ${u.role === 'USER' ? 'selected' : ''}>USER</option>
                  <option value="ADMIN" ${u.role === 'ADMIN' ? 'selected' : ''}>ADMIN</option>
                </select>
                <button
                  class="btn btn-primary-soft btn-sm"
                  type="button"
                  data-save-role="${u.id}"
                  ${isSelf ? 'disabled title="Không thể tự hạ quyền của chính mình"' : ''}
                >
                  Lưu
                </button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  }

  tbody.addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-save-role]');
    if (!btn) return;
    const targetId = Number(btn.dataset.saveRole);
    const select = tbody.querySelector(`select[data-user-id="${targetId}"]`);
    if (!select) return;

    const newRole = select.value;
    btn.disabled = true;
    try {
      const res = await AppApi.request(`/api/users/${targetId}/role`, {
        method: 'PATCH',
        body: { role: newRole }
      });
      AppApi.showToast(res.message || 'Cập nhật phân quyền thành công!');
      await loadUsers();
    } catch (err) {
      AppApi.showToast(err.message, 'error');
      btn.disabled = false;
    }
  });

  try {
    await loadUsers();
  } catch (err) {
    AppApi.showToast(err.message, 'error');
  }
})();
