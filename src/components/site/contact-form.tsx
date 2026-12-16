"use client";

import { useState, type FormEvent } from "react";

export function ContactForm() {
  const [submitted, setSubmitted] = useState(false);

  function previewForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
  }

  return (
    <form className="contact-form" onSubmit={previewForm}>
      <p className="form-note">
        Form preview only. It is not connected to email or message storage.
      </p>
      <div className="form-field">
        <label htmlFor="contact-name">Your name</label>
        <input
          className="site-input"
          id="contact-name"
          name="name"
          autoComplete="name"
          required
        />
      </div>
      <div className="form-field">
        <label htmlFor="contact-email">Email address</label>
        <input
          className="site-input"
          id="contact-email"
          name="email"
          type="email"
          autoComplete="email"
          required
        />
      </div>
      <div className="form-field">
        <label htmlFor="contact-message">Your message</label>
        <textarea
          className="site-input"
          id="contact-message"
          name="message"
          rows={5}
          required
        />
      </div>
      <button className="button button-outline" type="submit">
        Preview enquiry
      </button>
      <p className="form-status" role="status" aria-live="polite">
        {submitted
          ? "Preview complete. No message was sent."
          : "No message will be sent from this form."}
      </p>
    </form>
  );
}
