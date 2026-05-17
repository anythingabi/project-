document.addEventListener('DOMContentLoaded', () => {

    // --- Static Fields Binding ---
    const bindings = [
        { inputId: 'fullName', cvId: 'cv-fullName', defaultText: '' },
        { inputId: 'address', cvId: 'cv-address', defaultText: '' },
        { inputId: 'phone', cvId: 'cv-phone', defaultText: '' },
        { inputId: 'email', cvId: 'cv-email', defaultText: '' },
        { inputId: 'objective', cvId: 'cv-objective', defaultText: 'To provide quality of service in a challenging environment with merit and advancement that brings creative thoughts and career development.' },

        // Bio Data
        { inputId: 'dob', cvId: 'cv-dob', defaultText: '' },
        { inputId: 'gender', cvId: 'cv-gender', defaultText: '' },
        { inputId: 'marital', cvId: 'cv-marital', defaultText: '' },
        { inputId: 'stateOrigin', cvId: 'cv-stateOrigin', defaultText: '' },
        { inputId: 'lga', cvId: 'cv-lga', defaultText: '' },
        { inputId: 'nationality', cvId: 'cv-nationality', defaultText: '' },
        { inputId: 'language', cvId: 'cv-language', defaultText: '' },
        { inputId: 'religion', cvId: 'cv-religion', defaultText: '' }
    ];

    bindings.forEach(binding => {
        const inputElement = document.getElementById(binding.inputId);
        const cvElement = document.getElementById(binding.cvId);

        if (inputElement && cvElement) {
            inputElement.addEventListener('input', (e) => {
                const value = e.target.value.trim();
                cvElement.textContent = value || binding.defaultText;
            });
        }
    });

    // --- Customization Handlers ---
    // Photo Upload
    const photoUpload = document.getElementById('photo-upload');
    const cvPhotoWrapper = document.getElementById('cv-photo-wrapper');
    const cvPhoto = document.getElementById('cv-photo');

    if (photoUpload && cvPhotoWrapper && cvPhoto) {
        photoUpload.addEventListener('change', (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = function (event) {
                    cvPhoto.src = event.target.result;
                    cvPhotoWrapper.style.display = 'block';
                }
                reader.readAsDataURL(file);
            } else {
                cvPhotoWrapper.style.display = 'none';
                cvPhoto.src = '';
            }
        });
    }

    // Font Switcher
    const fontSelector = document.getElementById('font-selector');
    if (fontSelector) {
        fontSelector.addEventListener('change', (e) => {
            document.documentElement.style.setProperty('--font-cv', e.target.value);
        });
    }

    // Theme Color
    const colorBtns = document.querySelectorAll('.color-btn');
    colorBtns.forEach(btn => {
        btn.addEventListener('click', (e) => {
            colorBtns.forEach(b => b.classList.remove('active'));
            e.target.classList.add('active');
            document.documentElement.style.setProperty('--cv-theme-color', e.target.dataset.color);
        });
    });

    // --- Dynamic Sections ---

    let idCounter = 100;
    function generateId() { return idCounter++; }

    // State
    let educationData = [
        { id: generateId(), school: '', date: '', label: 'Primary School' },
        { id: generateId(), school: '', date: '', label: 'Secondary School' },
        { id: generateId(), school: '', date: '', label: 'University' }
    ];
    let skillData = [
        { id: generateId(), name: '', label: 'Skill 1' }
    ];
    let experienceData = [
        { id: generateId(), company: '', role: '', date: '', label: 'Experience 1' }
    ];
    let refereeData = [
        { id: generateId(), name: '', tel: '', label: 'Referee 1' },
        { id: generateId(), name: '', tel: '', label: 'Referee 2' }
    ];

    // ============================================================
    // KEY FIX: render = rebuild form only (on add/remove)
    //          updateCV = refresh CV preview only (on typing)
    // This prevents input fields from losing focus on each keystroke.
    // ============================================================

    // -- EDUCATION --
    function renderEducation() {
        const formList = document.getElementById('education-list');
        formList.innerHTML = '';
        educationData.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'dynamic-item';
            div.innerHTML = `
                <div class="item-header">
                    <h4>${item.label || 'School ' + (index + 1)}</h4>
                    <button class="btn-danger" data-remove-edu="${item.id}"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div class="input-row">
                    <div class="input-group"><label>School Name</label>
                        <input type="text" data-id="${item.id}" data-field="school" placeholder="e.g. University of Lagos" value="${item.school}">
                    </div>
                    <div class="input-group"><label>Dates</label>
                        <input type="text" data-id="${item.id}" data-field="date" placeholder="e.g. 2015 - 2019" value="${item.date}">
                    </div>
                </div>`;
            div.querySelectorAll('input').forEach(inp => {
                inp.addEventListener('input', e => {
                    const x = educationData.find(d => d.id == e.target.dataset.id);
                    if (x) { x[e.target.dataset.field] = e.target.value; updateCVEducation(); }
                });
            });
            div.querySelector('[data-remove-edu]').addEventListener('click', e => {
                const id = parseInt(e.currentTarget.dataset.removeEdu);
                educationData = educationData.filter(d => d.id !== id);
                renderEducation();
            });
            formList.appendChild(div);
        });
        updateCVEducation();
    }

    function updateCVEducation() {
        const cvList = document.getElementById('cv-education-list');
        cvList.innerHTML = '';
        educationData.forEach(item => {
            cvList.innerHTML += `<div class="list-item"><span class="list-item-left">${item.school}</span><span class="list-item-right">${item.date}</span></div>`;
        });
    }

    // -- PERSONAL SKILL --
    function renderSkill() {
        const formList = document.getElementById('skill-list');
        formList.innerHTML = '';
        skillData.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'dynamic-item';
            div.innerHTML = `
                <div class="item-header">
                    <h4>${item.label || 'Skill ' + (index + 1)}</h4>
                    <button class="btn-danger" data-remove-skill="${item.id}"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div class="input-row">
                    <div class="input-group"><label>Skill</label>
                        <input type="text" data-id="${item.id}" data-field="name" placeholder="e.g. Honesty" value="${item.name}">
                    </div>
                </div>`;
            div.querySelectorAll('input').forEach(inp => {
                inp.addEventListener('input', e => {
                    const x = skillData.find(d => d.id == e.target.dataset.id);
                    if (x) { x[e.target.dataset.field] = e.target.value; updateCVSkill(); }
                });
            });
            div.querySelector('[data-remove-skill]').addEventListener('click', e => {
                const id = parseInt(e.currentTarget.dataset.removeSkill);
                skillData = skillData.filter(d => d.id !== id);
                renderSkill();
            });
            formList.appendChild(div);
        });
        updateCVSkill();
    }

    function updateCVSkill() {
        const cvList = document.getElementById('cv-skill-list');
        cvList.innerHTML = '';
        skillData.forEach(item => {
            cvList.innerHTML += `<div class="list-item" style="padding-left:20px;"><span><i class="fa-solid fa-caret-right" style="font-size:0.8em;margin-right:8px;"></i>${item.name}</span></div>`;
        });
    }

    // -- EXPERIENCE --
    function renderExperience() {
        const formList = document.getElementById('experience-list');
        formList.innerHTML = '';
        experienceData.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'dynamic-item';
            div.innerHTML = `
                <div class="item-header">
                    <h4>${item.label || 'Experience ' + (index + 1)}</h4>
                    <button class="btn-danger" data-remove-exp="${item.id}"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div class="input-row">
                    <div class="input-group"><label>Company Name</label>
                        <input type="text" data-id="${item.id}" data-field="company" placeholder="e.g. Tech Corp" value="${item.company}">
                    </div>
                    <div class="input-group"><label>Role</label>
                        <input type="text" data-id="${item.id}" data-field="role" placeholder="e.g. Software Engineer" value="${item.role}">
                    </div>
                    <div class="input-group"><label>Date</label>
                        <input type="text" data-id="${item.id}" data-field="date" placeholder="e.g. 2020 - Present" value="${item.date}">
                    </div>
                </div>`;
            div.querySelectorAll('input').forEach(inp => {
                inp.addEventListener('input', e => {
                    const x = experienceData.find(d => d.id == e.target.dataset.id);
                    if (x) { x[e.target.dataset.field] = e.target.value; updateCVExperience(); }
                });
            });
            div.querySelector('[data-remove-exp]').addEventListener('click', e => {
                const id = parseInt(e.currentTarget.dataset.removeExp);
                experienceData = experienceData.filter(d => d.id !== id);
                renderExperience();
            });
            formList.appendChild(div);
        });
        updateCVExperience();
    }

    function updateCVExperience() {
        const cvList = document.getElementById('cv-experience-list');
        cvList.innerHTML = '';
        experienceData.forEach(item => {
            cvList.innerHTML += `<div class="exp-item"><span class="exp-company">${item.company}</span><span class="exp-role">${item.role}</span><span class="exp-date">${item.date}</span></div>`;
        });
    }

    // -- REFEREE --
    function renderReferee() {
        const formList = document.getElementById('referee-list');
        formList.innerHTML = '';
        refereeData.forEach((item, index) => {
            const div = document.createElement('div');
            div.className = 'dynamic-item';
            div.innerHTML = `
                <div class="item-header">
                    <h4>${item.label || 'Referee ' + (index + 1)}</h4>
                    <button class="btn-danger" data-remove-ref="${item.id}"><i class="fa-solid fa-trash"></i></button>
                </div>
                <div class="input-row">
                    <div class="input-group"><label>Name</label>
                        <input type="text" data-id="${item.id}" data-field="name" placeholder="e.g. Mr. John Smith" value="${item.name}">
                    </div>
                    <div class="input-group"><label>Tel</label>
                        <input type="text" data-id="${item.id}" data-field="tel" placeholder="e.g. 08012345678" value="${item.tel}">
                    </div>
                </div>`;
            div.querySelectorAll('input').forEach(inp => {
                inp.addEventListener('input', e => {
                    const x = refereeData.find(d => d.id == e.target.dataset.id);
                    if (x) { x[e.target.dataset.field] = e.target.value; updateCVReferee(); }
                });
            });
            div.querySelector('[data-remove-ref]').addEventListener('click', e => {
                const id = parseInt(e.currentTarget.dataset.removeRef);
                refereeData = refereeData.filter(d => d.id !== id);
                renderReferee();
            });
            formList.appendChild(div);
        });
        updateCVReferee();
    }

    function updateCVReferee() {
        const cvList = document.getElementById('cv-referee-list');
        cvList.innerHTML = '';
        refereeData.forEach(item => {
            cvList.innerHTML += `<div class="referee-box"><span class="ref-name">${item.name}</span><span class="ref-tel"><strong>Tel:</strong> ${item.tel}</span></div>`;
        });
    }

    // Add Buttons
    document.getElementById('add-education-btn').addEventListener('click', () => {
        educationData.push({ id: generateId(), school: '', date: '' });
        renderEducation();
    });
    document.getElementById('add-skill-btn').addEventListener('click', () => {
        skillData.push({ id: generateId(), name: '' });
        renderSkill();
    });
    document.getElementById('add-experience-btn').addEventListener('click', () => {
        experienceData.push({ id: generateId(), company: '', role: '', date: '' });
        renderExperience();
    });
    document.getElementById('add-referee-btn').addEventListener('click', () => {
        refereeData.push({ id: generateId(), name: '', tel: '' });
        renderReferee();
    });

    // Initial render
    renderEducation();
    renderSkill();
    renderExperience();
    renderReferee();

    // ============================================================
    // PAYMENT GATE — 2-Step Manual Bank Transfer System
    // IMPORTANT: Change UNLOCK_CODE to your own secret word.
    // Only share this code with customers AFTER verifying payment.
    // ============================================================
    const UNLOCK_CODE = 'CV2024'; // ← Change this to your secret code
    const YOUR_WHATSAPP = '2349052459437'; // ← Replace with your WhatsApp number (with country code, no +)

    const modal = document.getElementById('payment-modal');
    const downloadBtn = document.getElementById('download-pdf-btn');
    const cancelBtn = document.getElementById('cancel-payment-btn');
    const confirmBtn = document.getElementById('confirm-payment-btn');
    const step1 = document.getElementById('modal-step-1');
    const step2 = document.getElementById('modal-step-2');
    const stepDot1 = document.getElementById('step-dot-1');
    const stepDot2 = document.getElementById('step-dot-2');
    const backBtn = document.getElementById('back-to-step1-btn');
    const unlockBtn = document.getElementById('unlock-download-btn');
    const unlockError = document.getElementById('unlock-error');

    // Open modal
    downloadBtn.addEventListener('click', () => {
        goToStep(1);
        modal.classList.add('active');
    });

    // Cancel / close
    cancelBtn.addEventListener('click', () => {
        modal.classList.remove('active');
    });

    // Back to step 1
    backBtn.addEventListener('click', () => {
        goToStep(1);
    });

    // Close modal when clicking the dark overlay (outside the box)
    modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.remove('active');
    });

    // STEP 1 — "I've Paid" button: validate inputs then open WhatsApp
    confirmBtn.addEventListener('click', () => {
        const ref = document.getElementById('transfer-ref').value.trim();
        const name = document.getElementById('payer-name').value.trim();
        const phone = document.getElementById('payer-phone').value.trim();

        if (!ref) {
            shakeInput('transfer-ref');
            return;
        }
        if (!name) {
            shakeInput('payer-name');
            return;
        }
        if (!phone) {
            shakeInput('payer-phone');
            return;
        }

        // Build WhatsApp message with customer's details
        const message =
            `Hello! I just paid ₦200 for a CV download.\n\n` +
            `*Name:* ${name}\n` +
            `*WhatsApp:* ${phone}\n` +
            `*Transfer Ref:* ${ref}\n\n` +
            `Please verify and send me the unlock code. Thank you!`;

        const waURL = `https://wa.me/${YOUR_WHATSAPP}?text=${encodeURIComponent(message)}`;

        // Open WhatsApp in a new tab
        window.open(waURL, '_blank');

        // Move to step 2
        goToStep(2);
    });

    // STEP 2 — Check unlock code and download
    unlockBtn.addEventListener('click', () => {
        const entered = document.getElementById('unlock-code-input').value.trim().toUpperCase();
        const correct = UNLOCK_CODE.toUpperCase();

        if (entered === correct) {
            unlockError.style.display = 'none';
            modal.classList.remove('active');
            setTimeout(() => {
                downloadCV();
            }, 400);
        } else {
            unlockError.style.display = 'block';
            shakeInput('unlock-code-input');
        }
    });

    // Allow pressing Enter on unlock code input
    document.getElementById('unlock-code-input').addEventListener('keydown', (e) => {
        if (e.key === 'Enter') unlockBtn.click();
    });

    // Helper: switch between step 1 and step 2
    function goToStep(n) {
        if (n === 1) {
            step1.style.display = 'block';
            step2.style.display = 'none';
            stepDot1.classList.add('active');
            stepDot2.classList.remove('active');
            unlockError.style.display = 'none';
            document.getElementById('unlock-code-input').value = '';
        } else {
            step1.style.display = 'none';
            step2.style.display = 'block';
            stepDot1.classList.remove('active');
            stepDot2.classList.add('active');
            setTimeout(() => document.getElementById('unlock-code-input').focus(), 300);
        }
    }

    // Helper: shake an input to signal validation error
    function shakeInput(id) {
        const el = document.getElementById(id);
        el.classList.add('input-shake');
        el.focus();
        setTimeout(() => el.classList.remove('input-shake'), 500);
    }

    function downloadCV() {
        const cvElement = document.getElementById('cv-preview');
        const opt = {
            margin: 0,
            filename: 'My_CV.pdf',
            image: { type: 'jpeg', quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };
        html2pdf().set(opt).from(cvElement).save();
    }

});
