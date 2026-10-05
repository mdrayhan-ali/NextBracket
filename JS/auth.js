// Auth module - handles login, signup, OTP verification, logout

// Login handler
async function handleLogin(e) {
  e.preventDefault();
  const email = document.getElementById('loginEmail').value.trim();
  const password = document.getElementById('loginPassword').value;
  const rememberMe = document.getElementById('rememberMe')?.checked || false;
  const errorEl = document.getElementById('loginError');
  const btn = document.getElementById('loginBtn');
  
  errorEl.textContent = '';
  errorEl.classList.add('hidden');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Logging in...';
  
  try {
    const data = await api.post('/v1/auth/login', { email, password, rememberMe });
    const target = data.hasActiveRoadmap ? 'dashboard.html' : 'goal.html';
    window.location.href = target;
  } catch (err) {
    errorEl.textContent = err.message || 'Login failed. Please try again.';
    errorEl.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Login';
  }
}

// Signup handler
async function handleSignup(e) {
  e.preventDefault();
  const fullName = document.getElementById('signupName').value.trim();
  const email = document.getElementById('signupEmail').value.trim();
  const password = document.getElementById('signupPassword').value;
  const confirm = document.getElementById('signupConfirm').value;
  const errorEl = document.getElementById('signupError');
  const btn = document.getElementById('signupBtn');
  
  errorEl.textContent = '';
  errorEl.classList.add('hidden');
  
  // Client-side validation
  if (password !== confirm) {
    errorEl.textContent = 'Passwords do not match.';
    errorEl.classList.remove('hidden');
    return;
  }
  if (password.length < 8) {
    errorEl.textContent = 'Password must be at least 8 characters.';
    errorEl.classList.remove('hidden');
    return;
  }
  
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Creating account...';
  
  try {
    await api.post('/v1/auth/register', { email, password, fullName });
    // Show OTP section
    document.getElementById('signupForm').classList.add('hidden');
    document.getElementById('otpSection').classList.remove('hidden');
    document.getElementById('otpEmail').textContent = email;
    // Store email for OTP verification
    window._signupEmail = email;
  } catch (err) {
    errorEl.textContent = err.message || 'Registration failed. Please try again.';
    errorEl.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Create Account';
  }
}

// OTP verification handler
async function handleVerifyOtp(e) {
  e.preventDefault();
  const otp = document.getElementById('otpInput').value.trim();
  const email = window._signupEmail;
  const errorEl = document.getElementById('otpError');
  const btn = document.getElementById('verifyOtpBtn');
  
  if (!otp || otp.length !== 6) {
    errorEl.textContent = 'Please enter the 6-digit code.';
    errorEl.classList.remove('hidden');
    return;
  }
  
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span> Verifying...';
  
  try {
    await api.post('/v1/auth/otp/verify', { email, otp });
    // Redirect to login
    window.location.href = 'login.html?verified=true';
  } catch (err) {
    errorEl.textContent = err.message || 'Invalid code. Please try again.';
    errorEl.classList.remove('hidden');
    btn.disabled = false;
    btn.textContent = 'Verify Email';
  }
}

// Resend OTP
async function handleResendOtp() {
  const email = window._signupEmail;
  try {
    await api.post('/v1/auth/otp/request', { email });
    // Show success briefly
    const msg = document.getElementById('otpResendMsg');
    if (msg) { msg.textContent = 'Code resent!'; msg.classList.remove('hidden'); }
  } catch (err) {
    console.error('Failed to resend OTP:', err);
  }
}

// Logout
async function handleLogout(e) {
  if (e) e.preventDefault();
  await api.post('/v1/auth/logout', {});
  window.location.href = 'login.html';
}

// Google OAuth
function handleGoogleLogin() {
  window.location.href = api.baseUrl + '/v1/auth/google';
}

// Check for verified query param on login page
(function() {
  if (window.location.pathname.includes('login') && window.location.search.includes('verified=true')) {
    const msg = document.createElement('div');
    msg.className = 'alert alert-success';
    msg.textContent = 'Email verified! You can now login.';
    const form = document.querySelector('.auth-card') || document.querySelector('form');
    if (form) form.prepend(msg);
  }
})();
