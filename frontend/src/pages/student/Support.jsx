import { PageHeader } from '../../components/ui.jsx';

const FAQS = [
  {
    q: 'I funded my wallet but the balance did not change. What should I do?',
    a: 'Open Wallet and find the payment under Pending payments. Click Verify payment. The server checks the transaction with Paystack and credits your wallet once. If it still fails, contact support with the payment reference.',
  },
  {
    q: 'Can I pay school fees directly with Paystack?',
    a: 'Yes. On the School Fees page choose Pay with Paystack, or fund your wallet first and choose Pay from Wallet. Paid fees show a receipt that you can print or save as PDF.',
  },
  {
    q: 'Why can I not see some courses on the registration page?',
    a: 'Courses are shown for your department, your academic level and the current semester only. Contact the registry if a course you expect is missing.',
  },
  {
    q: 'My results are not showing. Why?',
    a: 'Results appear only after the registry publishes them. If a course you registered for is not listed after results are released, contact your department.',
  },
  {
    q: 'I did not receive the email verification or password reset link.',
    a: 'Check your spam or promotions folder. Wait a few minutes before trying again. If the email still does not arrive, contact support from the email address on your student record.',
  },
  {
    q: 'How is GPA calculated?',
    a: 'Grade points are A = 5, B = 4, C = 3, D = 2, E = 1 and F = 0. GPA is the sum of (credit units × grade point) divided by total credit units for the semester. CGPA uses all published semesters.',
  },
];

export default function StudentSupport() {
  return (
    <div>
      <PageHeader
        eyebrow="Help centre"
        title="Student Support"
        text="Answers to common questions, and how to reach the support desk."
      />

      <div className="grid-2">
        <section className="card">
          <div className="card__head">
            <h2>Contact the support desk</h2>
          </div>
          <p className="muted-text">
            Include your matriculation number and any payment reference so we can help you faster.
          </p>
          <dl className="detail-list">
            <div>
              <dt>Email</dt>
              <dd>
                <a className="text-link" href="mailto:support@aurelia.edu.ng">support@aurelia.edu.ng</a>
              </dd>
            </div>
            <div>
              <dt>Phone</dt>
              <dd>
                <a className="text-link" href="tel:+2348000000000">+234 800 000 0000</a>
              </dd>
            </div>
            <div>
              <dt>Office hours</dt>
              <dd>Monday to Friday, 8:00 – 16:00</dd>
            </div>
            <div>
              <dt>ICT help desk</dt>
              <dd>Student Centre, Ground Floor, Room G12</dd>
            </div>
          </dl>
          <div className="form-actions">
            <a className="btn btn--gold btn--sm" href="mailto:support@aurelia.edu.ng?subject=Student%20support%20request">
              Email Support
            </a>
          </div>
        </section>

        <section className="card">
          <div className="card__head">
            <h2>Frequently asked questions</h2>
          </div>
          <div className="faq">
            {FAQS.map((item) => (
              <details key={item.q} className="faq__item">
                <summary>{item.q}</summary>
                <p>{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
