document.addEventListener('DOMContentLoaded', () => {
  const inputMode = document.getElementById('inputMode');
  const form = document.getElementById('verifyForm');
  const input = document.getElementById('certCodeInput');
  const loading = document.getElementById('loadingState');
  const result = document.getElementById('resultState');

  function setVisible(element) {
    [inputMode, loading, result].forEach((node) => node.classList.toggle('hidden', node !== element));
  }

  function showMessage(title, message) {
    result.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = title;
    heading.style.color = 'var(--red)';
    const copy = document.createElement('p');
    copy.className = 'text-muted mt-1';
    copy.textContent = message;
    result.append(heading, copy);
    setVisible(result);
  }

  function showCertificate(certificate, status) {
    result.replaceChildren();
    const heading = document.createElement('h2');
    heading.textContent = status === 'VALID' ? 'Certificate Valid' : 'Certificate Revoked';
    heading.style.color = status === 'VALID' ? 'var(--green)' : 'var(--red)';
    const details = document.createElement('div');
    details.className = 'cert-details-box';
    [
      ['Recipient', certificate.recipient],
      ['Goal', certificate.goal],
      ['Issue date', new Date(certificate.issueDate).toLocaleDateString()],
      ['Certificate ID', certificate.certificateId],
      ['Issued by', certificate.issuedBy],
    ].forEach(([label, value]) => {
      const row = document.createElement('div');
      row.className = 'detail-row';
      const key = document.createElement('span'); key.className = 'detail-label'; key.textContent = label;
      const val = document.createElement('span'); val.className = 'detail-value'; val.textContent = value;
      row.append(key, val); details.append(row);
    });
    result.append(heading, details);
    setVisible(result);
  }

  async function verify(code) {
    setVisible(loading);
    try {
      const certificate = await api.get(`/v1/certificates/verify/${encodeURIComponent(code)}`);
      if (certificate.status === 'NOT_FOUND') {
        showMessage('Certificate not found', 'No certificate uses that ID.');
      } else if (certificate.status === 'VALID' || certificate.status === 'REVOKED') {
        showCertificate(certificate, certificate.status);
      } else {
        showMessage('Verification unavailable', 'The verification service returned an unexpected response.');
      }
    } catch (error) {
      showMessage(
        error?.status === 404 ? 'Certificate not found' : 'Verification unavailable',
        error?.status === 404 ? 'No valid certificate uses that ID.' : 'Please try again shortly.',
      );
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (input.value.trim()) verify(input.value.trim());
  });
  const code = new URLSearchParams(window.location.search).get('code');
  if (code) verify(code); else setVisible(inputMode);
});
