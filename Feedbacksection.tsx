import React, { useRef, useState } from 'react';
import { sanitizeErrorText } from '../lib/authErrors';
import { supabase, supabaseConfigStatus } from '../lib/supabaseClient';
import { FEEDBACK_SUBMITTED_EVENT } from './DashboardSection';

export function FeedbackSection() {
  const [area, setArea] = useState('');
  const [timeOfTravel, setTimeOfTravel] = useState('');
  const [modeOfTransport, setModeOfTransport] = useState('');
  const [lightingCondition, setLightingCondition] = useState('');
  const [publicPresence, setPublicPresence] = useState('');
  const [comfortScore, setComfortScore] = useState('');
  const [environmentalConcerns, setEnvironmentalConcerns] = useState('');
  const [behaviourChange, setBehaviourChange] = useState('');
  const [additionalComments, setAdditionalComments] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const inFlightRef = useRef(false);
  const lastSubmissionRef = useRef<{ signature: string; timestamp: number } | null>(
    null
  );

  const [status, setStatus] = useState<{
    type: 'success' | 'error' | 'idle';
    text: string;
  }>({ type: 'idle', text: '' });

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlightRef.current) return;
    setStatus({ type: 'idle', text: '' });

    if (!supabase || !supabaseConfigStatus.isValid) {
      setStatus({
        type: 'error',
        text:
          supabaseConfigStatus.errorMessage ||
          'Unable to connect to the feedback service right now.',
      });
      return;
    }

    const trimmedArea = area.trim();
    const trimmedTime = timeOfTravel.trim();
    if (!trimmedArea || !trimmedTime) {
      setStatus({
        type: 'error',
        text: 'Please fill in both Location / Area and Time of travel.',
      });
      return;
    }

    // Exact database column names in journey_feedback
    const payload = {
      Area: trimmedArea,
      Time_of_travel: trimmedTime,
      Mode_of_transport: modeOfTransport.trim() || null,
      Lighting_Condition: lightingCondition.trim() || null,
      public_presence: publicPresence.trim() || null,
      comfort_score: comfortScore.trim() ? Number(comfortScore.trim()) : null,
      Environment_concern: environmentalConcerns.trim() || null,
      Behaviour_change: behaviourChange.trim() || null,
      Additional_comments: additionalComments.trim() || null,
    };

    // Guard against accidental duplicate submissions of identical payloads within 60 seconds
    const signature = JSON.stringify(payload);
    const now = Date.now();
    if (
      lastSubmissionRef.current &&
      lastSubmissionRef.current.signature === signature &&
      now - lastSubmissionRef.current.timestamp < 60_000
    ) {
      setStatus({
        type: 'error',
        text: 'This exact journey feedback was just submitted. Update your details if you would like to record a different journey.',
      });
      return;
    }

    inFlightRef.current = true;
    setSubmitting(true);
    try {
      let { error } = await supabase.from('journey_feedback').insert(payload);

      if (
        error &&
        error.code === '42703' &&
        error.message.includes('Lighting_Condition')
      ) {
        const { Lighting_Condition: _omitted, ...fallbackPayload } = payload;
        const retry = await supabase
          .from('journey_feedback')
          .insert(fallbackPayload);
        error = retry.error;
      }

      if (error) {
        throw error;
      }

      lastSubmissionRef.current = { signature, timestamp: Date.now() };

      setArea('');
      setTimeOfTravel('');
      setModeOfTransport('');
      setLightingCondition('');
      setPublicPresence('');
      setComfortScore('');
      setEnvironmentalConcerns('');
      setBehaviourChange('');
      setAdditionalComments('');

      setStatus({
        type: 'success',
        text: 'Thank you! Your feedback has been submitted and the live dashboard has been updated.',
      });

      // Immediately notify the live dashboard to refresh
      window.dispatchEvent(new CustomEvent(FEEDBACK_SUBMITTED_EVENT));
    } catch (err) {
      const message =
        err && typeof err === 'object' && 'message' in err
          ? sanitizeErrorText(String((err as { message: unknown }).message))
          : 'Unexpected error while submitting feedback.';
      setStatus({
        type: 'error',
        text: `Could not save your feedback: ${message}. Please try again.`,
      });
    } finally {
      inFlightRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section className="section feedback-section" id="feedback">
      <div className="feedback-intro">
        <p className="eyebrow">SHARE FEEDBACK</p>
        <h2>Your experience can add to the insight.</h2>
        <p>
          Share details about a journey. Please do not include your name, phone
          number, home address or other identifying information.
        </p>
        <div className="privacy-note">
          <strong>Privacy &amp; Community Note</strong>
          <br />
          Only submit information you are comfortable sharing. Every response helps
          us understand travel experiences and work towards safer journeys.
        </div>
      </div>

      <form id="feedbackForm" className="feedback-form" onSubmit={handleSubmit}>
        <div className="form-row">
          <div className="field">
            <label htmlFor="area">Location / Area *</label>
            <input
              id="area"
              name="area"
              required
              maxLength={120}
              value={area}
              onChange={(e) => setArea(e.target.value)}
              placeholder="e.g. Gomti Nagar"
            />
          </div>
          <div className="field">
            <label htmlFor="time_of_travel">Time of travel *</label>
            <select
              id="time_of_travel"
              name="time_of_travel"
              required
              value={timeOfTravel}
              onChange={(e) => setTimeOfTravel(e.target.value)}
            >
              <option value="">Select time</option>
              <option value="Morning">Morning</option>
              <option value="Afternoon">Afternoon</option>
              <option value="Evening">Evening</option>
              <option value="Night">Night</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="mode_of_transport">Mode of transport</label>
            <select
              id="mode_of_transport"
              name="mode_of_transport"
              value={modeOfTransport}
              onChange={(e) => setModeOfTransport(e.target.value)}
            >
              <option value="">Select mode</option>
              <option value="Walking">Walking</option>
              <option value="Public transport">Public transport</option>
              <option value="Cab / Auto">Cab / Auto</option>
              <option value="Personal vehicle">Personal vehicle</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="lighting_condition">Lighting condition</label>
            <select
              id="lighting_condition"
              name="lighting_condition"
              value={lightingCondition}
              onChange={(e) => setLightingCondition(e.target.value)}
            >
              <option value="">Select condition</option>
              <option value="Good">Good</option>
              <option value="Average">Average</option>
              <option value="Poor">Poor</option>
              <option value="Not sure">Not sure</option>
            </select>
          </div>
        </div>

        <div className="form-row">
          <div className="field">
            <label htmlFor="public_presence">Public presence</label>
            <select
              id="public_presence"
              name="public_presence"
              value={publicPresence}
              onChange={(e) => setPublicPresence(e.target.value)}
            >
              <option value="">Select level</option>
              <option value="High">High</option>
              <option value="Moderate">Moderate</option>
              <option value="Low">Low</option>
              <option value="Almost none">Almost none</option>
              <option value="Not sure">Not sure</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="comfort_score">Comfort score (1–5)</label>
            <select
              id="comfort_score"
              name="comfort_score"
              value={comfortScore}
              onChange={(e) => setComfortScore(e.target.value)}
            >
              <option value="">Select score</option>
              <option value="1">1 – Very uncomfortable</option>
              <option value="2">2 – Uncomfortable</option>
              <option value="3">3 – Neutral</option>
              <option value="4">4 – Comfortable</option>
              <option value="5">5 – Very comfortable</option>
            </select>
          </div>
        </div>

        <div className="field">
          <label htmlFor="environmental_concerns">Environmental concerns</label>
          <textarea
            id="environmental_concerns"
            name="environmental_concerns"
            rows={3}
            maxLength={1000}
            value={environmentalConcerns}
            onChange={(e) => setEnvironmentalConcerns(e.target.value)}
            placeholder="Lighting, roads, crowding, transport access, etc."
          />
        </div>

        <div className="field">
          <label htmlFor="behaviour_change">What did you do?</label>
          <textarea
            id="behaviour_change"
            name="behaviour_change"
            rows={3}
            maxLength={1000}
            value={behaviourChange}
            onChange={(e) => setBehaviourChange(e.target.value)}
            placeholder="For example, changed route, waited, changed transport, or no change."
          />
        </div>

        <div className="field">
          <label htmlFor="additional_comments">
            Additional comments (optional)
          </label>
          <textarea
            id="additional_comments"
            name="additional_comments"
            rows={3}
            maxLength={1500}
            value={additionalComments}
            onChange={(e) => setAdditionalComments(e.target.value)}
            placeholder="Anything else you would like to share"
          />
        </div>

        <button
          className="button button-primary submit-button"
          id="submitButton"
          type="submit"
          disabled={submitting}
        >
          {submitting ? 'Submitting...' : 'Submit feedback'}
        </button>

        <p
          id="formStatus"
          className={`form-message ${status.type !== 'idle' ? status.type : ''}`}
          role="status"
          aria-live="polite"
        >
          {status.text}
        </p>
      </form>
    </section>
  );
}
