import { useState } from "react";
import "./style.css";
import { csrfFetch } from "../../utils/csrf.js";

const initialForm = {
  full_name: "",
  email: "",
  phone: "",
  date_of_birth: "",
  gender: "",
  student_id: "",
  department: "",
  semester: "",
  academic_year: "",
  employee_id: "",
  designation: "",
  qualification: "",
  experience: "",
  join_date: "",
  password: "",
  confirm_password: "",
};

function RegistrationField({
  id,
  name,
  label,
  value,
  onChange,
  type = "text",
  placeholder = "",
  hint,
  min,
  step,
  wide = false,
  disabled,
}) {
  return (
    <div className={`registration-field${wide ? " field-wide" : ""}`}>
      <label htmlFor={id}>{label} <span>*</span></label>
      <input
        id={id}
        name={name}
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        min={min}
        step={step}
        autoComplete={name === "password" || name === "confirm_password" ? "new-password" : undefined}
        required
        disabled={disabled}
      />
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}

function GenderField({ value, onChange, disabled }) {
  return (
    <div className="registration-field">
      <label htmlFor="reg-gender">Gender <span>*</span></label>
      <select
        id="reg-gender"
        name="gender"
        value={value}
        onChange={onChange}
        required
        disabled={disabled}
      >
        <option value="">Select gender</option>
        <option value="female">Female</option>
        <option value="male">Male</option>
        <option value="other">Other</option>
      </select>
    </div>
  );
}

export default function StudentRegistration({ onBack, initialAccountType = "student" }) {
  const [accountType, setAccountType] = useState(initialAccountType);
  const [form, setForm] = useState(initialForm);
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value }));
    setError("");
    setSuccess("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading || success) return;

    setError("");
    if (form.password !== form.confirm_password) {
      setError("Passwords do not match.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must contain at least 8 characters.");
      return;
    }

    const payload = {
      username: form.email.trim(),
      email: form.email.trim().toLowerCase(),
      password: form.password,
      confirm_password: form.confirm_password,
      role: accountType,
      full_name: form.full_name.trim(),
      phone: form.phone.trim(),
      date_of_birth: form.date_of_birth,
      gender: form.gender,
      department: form.department.trim(),
    };

    if (accountType === "student") {
      payload.student_id = form.student_id.trim();
      payload.semester = Number(form.semester);
      payload.academic_year = form.academic_year.trim();
    } else {
      payload.employee_id = form.employee_id.trim();
      payload.designation = form.designation.trim();
      payload.qualification = form.qualification.trim();
      payload.experience = Number(form.experience);
      payload.join_date = form.join_date;
    }

    setLoading(true);
    try {
      const response = await csrfFetch("/register/", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      let data;
      try {
        data = await response.json();
      } catch {
        throw new Error("The server returned an invalid response.");
      }

      if (!response.ok || data?.success !== true) {
        throw new Error(
          data?.error ||
            data?.message ||
            `Registration failed (HTTP ${response.status}).`
        );
      }

      const roleLabel = accountType === "student" ? "Student" : "Faculty";
      setSuccess(
        `${data.message || "Registration successful."} Your ${roleLabel} account is pending Admin approval.`
      );
    } catch (requestError) {
      setError(
        requestError instanceof TypeError
          ? "Unable to connect to the server. Please try again."
          : requestError instanceof Error
            ? requestError.message
            : "Unable to complete registration."
      );
    } finally {
      setLoading(false);
    }
  };

  const isStudent = accountType === "student";
  const disabled = loading || Boolean(success);

  return (
    <div className="student-registration">
      <aside className="registration-sidebar">
        <button
          type="button"
          className="registration-back"
          onClick={onBack}
          disabled={loading}
        >
          <span aria-hidden="true">‹</span> Back to sign in
        </button>

        <div className="registration-brand">
          <div className="brand-icon" aria-hidden="true">▣</div>
          <h1>Join the UniManage community</h1>
          <p>
            Create your university profile to access courses, academic
            records, notices, and the tools designed for your studies.
          </p>

          <div className="registration-steps">
            <div className="registration-step">
              <span className="step-number">1</span>
              <div>
                <h3>Choose your account type</h3>
                <p>Select Student or Faculty to continue.</p>
              </div>
            </div>
            <div className="registration-step">
              <span className="step-number">2</span>
              <div>
                <h3>Complete your profile</h3>
                <p>Provide your university ID and account details.</p>
              </div>
            </div>
            <div className="registration-step">
              <span className="step-number">3</span>
              <div>
                <h3>Submit for verification</h3>
                <p>The administration will review your application.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="registration-footer">
          Academic Year · UniManage University System
        </div>
      </aside>

      <main className="registration-main">
        <div className="registration-form-wrap">
          <header className="registration-heading">
            <h2>Create your {isStudent ? "Student" : "Faculty"} account</h2>
            <p>Enter your details exactly as they appear in university records.</p>
          </header>

          <div className="account-type" aria-label="Account type">
            <button
              type="button"
              className={`account-type-option${isStudent ? " selected" : ""}`}
              aria-pressed={isStudent}
              onClick={() => {
                setAccountType("student");
                setError("");
                setSuccess("");
              }}
              disabled={loading}
            >
              <span className="account-type-icon" aria-hidden="true">♙</span>
              <span>
                <strong>Student</strong>
                <small>Enroll and access your studies</small>
              </span>
            </button>
            <button
              type="button"
              className={`account-type-option${!isStudent ? " selected" : ""}`}
              aria-pressed={!isStudent}
              onClick={() => {
                setAccountType("teacher");
                setError("");
                setSuccess("");
              }}
              disabled={loading}
            >
              <span className="account-type-icon" aria-hidden="true">♧</span>
              <span>
                <strong>Faculty</strong>
                <small>Register as a university teacher</small>
              </span>
            </button>
          </div>

          <form onSubmit={handleSubmit}>
            <section className="registration-section">
              <div className="section-heading">
                <span className="section-icon personal-icon" aria-hidden="true">♙</span>
                <div>
                  <h3>Personal information</h3>
                  <p>Your account contact details</p>
                </div>
              </div>
              <div className="registration-fields-grid">
                <RegistrationField
                  id="reg-full-name"
                  name="full_name"
                  label="Full Name"
                  value={form.full_name}
                  onChange={handleChange}
                  placeholder="Enter your full name"
                  disabled={disabled}
                />
                <RegistrationField
                  id="reg-email"
                  name="email"
                  label="Email Address"
                  type="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="name@university.edu"
                  disabled={disabled}
                />
                <RegistrationField
                  id="reg-phone"
                  name="phone"
                  label="Phone Number"
                  type="tel"
                  value={form.phone}
                  onChange={handleChange}
                  placeholder="Enter your phone number"
                  disabled={disabled}
                />
                <RegistrationField
                  id="reg-date-of-birth"
                  name="date_of_birth"
                  label="Date of Birth"
                  type="date"
                  value={form.date_of_birth}
                  onChange={handleChange}
                  disabled={disabled}
                />
                <GenderField
                  value={form.gender}
                  onChange={handleChange}
                  disabled={disabled}
                />
              </div>
            </section>

            {isStudent ? (
              <section className="registration-section">
                <div className="section-heading">
                  <span className="section-icon academic-icon" aria-hidden="true">▤</span>
                  <div>
                    <h3>Academic information</h3>
                    <p>Details used to verify your university record</p>
                  </div>
                </div>
                <div className="registration-fields-grid">
                  <RegistrationField
                    id="reg-student-id"
                    name="student_id"
                    label="Student ID"
                    value={form.student_id}
                    onChange={handleChange}
                    placeholder="Enter your registered Student ID"
                    hint="Use the Student ID created by your university Admin."
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-student-department"
                    name="department"
                    label="Department"
                    value={form.department}
                    onChange={handleChange}
                    placeholder="Enter department name or code"
                    hint="Must match an active department."
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-semester"
                    name="semester"
                    label="Current Semester"
                    type="number"
                    min="1"
                    step="1"
                    value={form.semester}
                    onChange={handleChange}
                    placeholder="e.g. 3"
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-academic-year"
                    name="academic_year"
                    label="Academic Year"
                    value={form.academic_year}
                    onChange={handleChange}
                    placeholder="e.g. 2025-2026"
                    disabled={disabled}
                  />
                </div>
              </section>
            ) : (
              <section className="registration-section">
                <div className="section-heading">
                  <span className="section-icon academic-icon" aria-hidden="true">▤</span>
                  <div>
                    <h3>Professional information</h3>
                    <p>Details used to verify your faculty record</p>
                  </div>
                </div>
                <div className="registration-fields-grid">
                  <RegistrationField
                    id="reg-employee-id"
                    name="employee_id"
                    label="Employee ID"
                    value={form.employee_id}
                    onChange={handleChange}
                    placeholder="Enter your Employee ID"
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-teacher-department"
                    name="department"
                    label="Department"
                    value={form.department}
                    onChange={handleChange}
                    placeholder="Enter department name or code"
                    hint="Must match an active department."
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-designation"
                    name="designation"
                    label="Designation"
                    value={form.designation}
                    onChange={handleChange}
                    placeholder="e.g. Lecturer"
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-qualification"
                    name="qualification"
                    label="Qualification"
                    value={form.qualification}
                    onChange={handleChange}
                    placeholder="Enter your highest qualification"
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-experience"
                    name="experience"
                    label="Experience (years)"
                    type="number"
                    min="0"
                    step="1"
                    value={form.experience}
                    onChange={handleChange}
                    placeholder="0"
                    disabled={disabled}
                  />
                  <RegistrationField
                    id="reg-join-date"
                    name="join_date"
                    label="Joining Date"
                    type="date"
                    value={form.join_date}
                    onChange={handleChange}
                    disabled={disabled}
                  />
                </div>
              </section>
            )}

            <section className="registration-section security-section">
              <div className="section-heading">
                <span className="section-icon security-icon" aria-hidden="true">♙</span>
                <div>
                  <h3>Account security</h3>
                  <p>Use at least 8 characters for your password</p>
                </div>
              </div>
              <div className="registration-fields-grid">
                <div className="registration-field">
                  <label htmlFor="reg-password">Password <span>*</span></label>
                  <div className="password-input-wrap">
                    <input
                      id="reg-password"
                      type={showPassword ? "text" : "password"}
                      name="password"
                      value={form.password}
                      onChange={handleChange}
                      autoComplete="new-password"
                      minLength={8}
                      required
                      disabled={disabled}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowPassword((visible) => !visible)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      disabled={disabled}
                    >
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
                <div className="registration-field">
                  <label htmlFor="reg-confirm-password">
                    Confirm Password <span>*</span>
                  </label>
                  <div className="password-input-wrap">
                    <input
                      id="reg-confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      name="confirm_password"
                      value={form.confirm_password}
                      onChange={handleChange}
                      autoComplete="new-password"
                      minLength={8}
                      required
                      disabled={disabled}
                    />
                    <button
                      type="button"
                      className="password-toggle"
                      onClick={() => setShowConfirmPassword((visible) => !visible)}
                      aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                      disabled={disabled}
                    >
                      {showConfirmPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                </div>
              </div>
            </section>

            {error && (
              <div className="registration-message error-message" role="alert">
                {error}
              </div>
            )}
            {success && (
              <div className="registration-message success-message" role="status">
                {success}
              </div>
            )}

            <div className="registration-submit-area">
              <p>Your application will be reviewed before account activation.</p>
              <button
                type="submit"
                className="registration-submit"
                disabled={loading || Boolean(success)}
              >
                {loading ? "Submitting…" : success ? "Submitted" : "Submit registration"}
                <span aria-hidden="true">›</span>
              </button>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
