document.addEventListener('DOMContentLoaded', () => {
  const loadingState = document.getElementById('loadingState');
  const errorState = document.getElementById('errorState');
  const certList = document.getElementById('certList');
  const requestCertForm = document.getElementById('requestCertForm');
  const formSuccess = document.getElementById('formSuccess');
  const formError = document.getElementById('formError');
  const submitBtn = document.getElementById('submitBtn');
  const finalAssessmentBtn = document.getElementById('finalAssessmentBtn');
  const targetRoleInput = document.getElementById('targetRole');
  let targetRoleId = null;

  function certificateCard(certificate) {
    const card = document.createElement('div');
    const role = certificate.targetRole?.name || 'NextBracket Learner';
    const code = certificate.certificateCode;
    card.className = 'cert-card';
    const details = document.createElement('div');
    details.className = 'cert-details';
    details.textContent = `${role} Certificate — ${certificate.status || 'VALID'} — issued ${new Date(certificate.issuedAt).toLocaleDateString()} (${code})`;
    const link = document.createElement('a');
    link.className = 'btn btn-outline';
    link.href = `verify.html?code=${encodeURIComponent(code)}`;
    link.target = '_blank';
    link.textContent = 'Verify';
    const pdfLink = document.createElement('a');
    pdfLink.className = 'btn btn-primary';
    pdfLink.href = `/v1/certificates/${encodeURIComponent(code)}/pdf`;
    pdfLink.download = `${code}.pdf`;
    pdfLink.textContent = 'Download PDF';
    card.append(details, link, pdfLink);
    return card;
  }

  async function loadProfile() {
    try {
      const profile = await api.get('/v1/profile/me');
      const role = profile.profile?.currentTargetRole;
      if (!role) throw new Error('Select a learning goal before requesting a certificate.');
      targetRoleId = role.id;
      targetRoleInput.value = role.name;
      document.getElementById('verifiedName').value = profile.fullName || '';
      await loadEligibility();
    } catch (error) {
      targetRoleInput.value = 'Select a learning goal first';
      formError.textContent = error?.message || 'Could not load your current goal.';
      formError.classList.remove('hidden');
      submitBtn.disabled = true;
    }
  }

  async function loadEligibility() {
    const eligibilityList = document.getElementById('eligibilityList');
    submitBtn.disabled = true;
    try {
      const eligibility = await api.get(`/v1/certificates/eligibility/${encodeURIComponent(targetRoleId)}`);
      eligibilityList.replaceChildren(...eligibility.requirements.map((requirement) => {
        const item = document.createElement('li');
        item.textContent = `${requirement.completed ? '✓' : '○'} ${requirement.label}`;
        return item;
      }));
      const certificateStatus = eligibility.certificate?.status;
      submitBtn.disabled = !eligibility.eligible || Boolean(certificateStatus);
      const byId = Object.fromEntries(eligibility.requirements.map((item) => [item.id, item.completed]));
      const readyForFinal = byId.skills && byId.units && byId.projects && !byId['final-assessment'];
      finalAssessmentBtn.classList.toggle('hidden', !readyForFinal);
      if (certificateStatus === 'VALID') {
        formSuccess.textContent = `Certificate ${eligibility.certificate.certificateCode} has already been issued.`;
        formSuccess.classList.remove('hidden');
      } else if (certificateStatus === 'REVOKED') {
        formError.textContent = 'Your previous certificate was revoked and cannot be reissued.';
        formError.classList.remove('hidden');
      } else if (!eligibility.eligible) {
        formError.textContent = 'Complete all listed requirements before generating your certificate.';
        formError.classList.remove('hidden');
      }
    } catch (error) {
      eligibilityList.replaceChildren();
      const item = document.createElement('li');
      item.textContent = error?.message || 'Could not verify certificate eligibility.';
      eligibilityList.append(item);
      submitBtn.disabled = true;
    }
  }

  async function loadCertificates() {
    try {
      const certificates = await api.get('/v1/certificates/my');
      loadingState.classList.add('hidden');
      certList.classList.remove('hidden');
      certList.replaceChildren();
      if (!certificates.length) {
        certList.textContent = 'No certificates yet. Complete your learning path to become eligible.';
        return;
      }
      certificates.forEach((certificate) => certList.append(certificateCard(certificate)));
    } catch (error) {
      loadingState.classList.add('hidden');
      errorState.textContent = error?.message || 'Could not load certificates.';
      errorState.classList.remove('hidden');
    }
  }

  requestCertForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fatherName = document.getElementById('fathersName').value.trim();
    const motherName = document.getElementById('mothersName').value.trim();
    const institution = document.getElementById('institution').value.trim();
    if (!targetRoleId || !fatherName || !institution) {
      formError.textContent = 'Select a goal and complete the required certificate information.';
      formError.classList.remove('hidden');
      return;
    }
    submitBtn.disabled = true;
    try {
      await api.post('/v1/certificates', { targetRoleId, fatherName, motherName, institution });
      formSuccess.classList.remove('hidden');
      await loadCertificates();
      await loadEligibility();
    } catch (error) {
      formError.textContent = error?.message || 'You are not eligible for a certificate yet.';
      formError.classList.remove('hidden');
    } finally {
      submitBtn.disabled = false;
    }
  });

  finalAssessmentBtn.addEventListener('click', async () => {
    finalAssessmentBtn.disabled = true;
    try {
      const exam = await api.post('/v1/exam/final/start', {});
      sessionStorage.setItem('nb_exam_id', exam.examId);
      sessionStorage.setItem('nb_exam_questions', JSON.stringify(exam.questions));
      sessionStorage.setItem('nb_exam_kind', 'FINAL_GOAL');
      window.location.href = 'assessment.html?kind=final';
    } catch (error) {
      formError.textContent = error?.message || 'Could not start the final assessment.';
      formError.classList.remove('hidden');
      finalAssessmentBtn.disabled = false;
    }
  });

  loadProfile();
  loadCertificates();
  const finalResult = new URLSearchParams(window.location.search).get('finalResult');
  if (finalResult === 'FAILED') {
    formError.textContent = 'The final assessment was not passed. Review your weak areas and try again.';
    formError.classList.remove('hidden');
  } else if (finalResult === 'PASSED') {
    formSuccess.textContent = 'Goal mastered! You are eligible to generate your certificate.';
    formSuccess.classList.remove('hidden');
  }
});
