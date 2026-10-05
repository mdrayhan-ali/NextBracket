document.addEventListener('DOMContentLoaded', () => {
  const runBtn = document.getElementById('runBtn');
  const codeEditor = document.getElementById('codeEditor');
  const languageSelect = document.getElementById('languageSelect');
  const outputArea = document.getElementById('outputArea');
  const statusIndicator = document.getElementById('statusIndicator');
  const testCasesContainer = document.getElementById('testCasesContainer');
  const testCasesList = document.getElementById('testCasesList');

  // Default code snippets
  const defaultCode = {
    javascript: 'console.log("Hello, NextBracket!");\n',
    python: 'print("Hello, NextBracket!")\n',
    java: 'public class Main {\n  public static void main(String[] args) {\n    System.out.println("Hello, NextBracket!");\n  }\n}\n',
    cpp: '#include <iostream>\nusing namespace std;\n\nint main() {\n  cout << "Hello, NextBracket!" << endl;\n  return 0;\n}\n'
  };

  // Set initial default code
  codeEditor.value = defaultCode[languageSelect.value];

  languageSelect.addEventListener('change', (e) => {
    // Only update if editor is empty or still has default code
    const currentCode = codeEditor.value;
    const isDefault = Object.values(defaultCode).includes(currentCode);
    if (!currentCode.trim() || isDefault) {
      codeEditor.value = defaultCode[e.target.value];
    }
  });

  // Handle Tab key in textarea
  codeEditor.addEventListener('keydown', function(e) {
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = this.selectionStart;
      const end = this.selectionEnd;
      this.value = this.value.substring(0, start) + '  ' + this.value.substring(end);
      this.selectionStart = this.selectionEnd = start + 2;
    }
  });

  runBtn.addEventListener('click', async () => {
    const code = codeEditor.value;
    const language = languageSelect.value;

    if (!code.trim()) {
      alert('Please enter some code to run.');
      return;
    }

    // UI Loading state
    runBtn.disabled = true;
    statusIndicator.classList.remove('hidden');
    outputArea.textContent = 'Executing...';
    testCasesContainer.classList.add('hidden');
    testCasesList.innerHTML = '';

    try {
      // Assuming api.js exposes `api.post`
      const response = await api.post('/v1/code-execution/run', {
        code,
        language
      });

      // Display main output
      if (response.timedOut) {
        outputArea.textContent = 'Execution timed out. Review the code or split the work into smaller steps.';
        outputArea.style.color = 'var(--red)';
      } else if (response.output) {
        outputArea.textContent = response.output;
      } else if (response.error) {
        outputArea.textContent = 'Error:\n' + response.error;
        outputArea.style.color = 'var(--red)';
      } else if (response.exitCode !== null && response.exitCode !== 0) {
        outputArea.textContent = `Execution finished with exit code ${response.exitCode}.`;
        outputArea.style.color = 'var(--red)';
      } else {
        outputArea.textContent = 'Execution finished with no output.';
      }
      
      // Reset text color if no error
      if (!response.error && !response.timedOut && (response.exitCode === null || response.exitCode === 0)) {
        outputArea.style.color = 'inherit';
      }

      // Display test cases if available
      if (response.testResults && response.testResults.length > 0) {
        testCasesContainer.classList.remove('hidden');
        response.testResults.forEach((test, index) => {
          const testEl = document.createElement('div');
          testEl.className = `test-case ${test.passed ? 'pass' : 'fail'}`;
          
          testEl.innerHTML = `
            <div class="test-case-header">
              ${test.passed ? '<i class="fa-solid fa-check-circle" style="color: var(--green);"></i>' : '<i class="fa-solid fa-times-circle" style="color: var(--red);"></i>'} 
              Test Case ${index + 1}
            </div>
            <div class="test-case-detail">
              <strong>Expected:</strong> ${test.expectedOutput}<br>
              <strong>Got:</strong> ${test.actualOutput}
            </div>
          `;
          testCasesList.appendChild(testEl);
        });
      }

    } catch (error) {
      console.error('Execution failed:', error);
      outputArea.textContent = 'Failed to execute code: ' + (error.message || 'Server error');
      outputArea.style.color = 'var(--red)';
    } finally {
      runBtn.disabled = false;
      statusIndicator.classList.add('hidden');
    }
  });
});
