
"use client";

import { useState } from "react";

export default function Home() {
  const [roomCode, setRoomCode] = useState("");
  const [message, setMessage] = useState("");
  const [activeTab, setActiveTab] = useState<"join" | "host">("join");

  function handleJoin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const cleanedCode = roomCode.trim().toUpperCase();

    if (!cleanedCode) {
      setMessage("Please enter a room code.");
      return;
    }

    setMessage(
      `Room code ${cleanedCode} is ready.`
    );
  }

  return (
    <main className="site-shell">

      {/* Navigation */}
      <header className="topbar">
        <a className="brand" href="/">
          <span className="brand-mark">Q</span>
          <span>
            Quiz<span className="brand-accent">Live</span>
          </span>
        </a>

        <nav className="nav-links">
          <a href="#how-it-works">How it works</a>
          <a href="#features">Features</a>
        </nav>

        <div className="nav-actions">
          <a className="login-link" href="#get-started">
            Log in
          </a>
          <a className="button button-small button-dark" href="#get-started">
            Get started ↗
          </a>
        </div>
      </header>

      {/* Hero Section */}
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow">
            <span className="live-dot" />
            THE LIVE QUIZ EXPERIENCE
          </div>

          <h1>
            Make every question
            <br />
            a <span>moment.</span>
          </h1>

          <p className="hero-description">
            Bring everyone together with live quizzes
            that are fun, fast, and easy to join.
            Learn something new while enjoying a
            little friendly competition.
          </p>

          <div className="hero-buttons">
            <a className="button button-primary" href="#get-started">
              Join a live quiz →
            </a>

            <a className="text-button" href="#how-it-works">
              See how it works ↓
            </a>
          </div>

          <div className="social-proof">
            <div className="avatar-stack">
              <span>J</span>
              <span>M</span>
              <span>A</span>
              <span>K</span>
            </div>

            <p>
              <strong>Learn together.</strong>
              <br />
              <span>Play together. Have fun.</span>
            </p>
          </div>
        </div>

        {/* Quiz Preview */}
        <div className="hero-art">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />

          <div className="floating-chip chip-top">
            <span className="chip-icon">✦</span>
            Quick questions
          </div>

          <div className="quiz-card">
            <div className="quiz-card-top">
              <span className="mini-brand">
                <span className="mini-mark">Q</span>
                QuizLive
              </span>

              <span className="live-label">
                <i /> LIVE NOW
              </span>
            </div>

            <div className="question-count">
              QUESTION 04 <span>/ 10</span>
            </div>

            <h2>
              Which planet is known as the Red Planet?
            </h2>

            <div className="answer-list">
              <div className="answer answer-purple">
                <b>A</b>
                <span>Venus</span>
              </div>

              <div className="answer answer-correct">
                <b>B</b>
                <span>Mars</span>
                <strong>✓</strong>
              </div>

              <div className="answer answer-blue">
                <b>C</b>
                <span>Jupiter</span>
              </div>

              <div className="answer answer-yellow">
                <b>D</b>
                <span>Mercury</span>
              </div>
            </div>

            <div className="quiz-card-footer">
              <span>⏱ 00:12</span>
              <span>● ● ● ● ● ●</span>
              <span>04 / 10</span>
            </div>
          </div>

          <div className="floating-chip chip-bottom">
            <span>🏆</span>
            <span>
              <strong>Nice work!</strong>
              <small>You got 850 points</small>
            </span>
          </div>

          <div className="sparkle sparkle-one">✳</div>
          <div className="sparkle sparkle-two">✦</div>
        </div>
      </section>

      {/* Benefits */}
      <section className="trust-strip">
        <span>MADE FOR GROUPS</span>
        <i />
        <span>INSTANT JOINING</span>
        <i />
        <span>FRIENDLY COMPETITION</span>
        <i />
        <span>LEARNING THAT FEELS LIKE PLAY</span>
      </section>

      {/* Join and Host */}
      <section className="start-section" id="get-started">
        <div className="section-heading">
          <div className="eyebrow">READY WHEN YOU ARE</div>

          <h2>Jump into the action.</h2>

          <p>
            Join a quiz with a code, or get things
            started as a host.
          </p>
        </div>

        <div className="start-card">
          <div className="start-tabs">
            <button
              className={
                activeTab === "join"
                  ? "start-tab selected"
                  : "start-tab"
              }
              onClick={() => {
                setActiveTab("join");
                setMessage("");
              }}
            >
              Join a quiz
            </button>

            <button
              className={
                activeTab === "host"
                  ? "start-tab selected"
                  : "start-tab"
              }
              onClick={() => {
                setActiveTab("host");
                setMessage(
                  "Host mode selected. Sign in to create your quiz."
                );
              }}
            >
              Host a quiz
            </button>
          </div>

          {activeTab === "join" ? (
            <form className="join-form" onSubmit={handleJoin}>
              <label htmlFor="room-code">
                Enter your room code
              </label>

              <div className="input-row">
                <input
                  id="room-code"
                  value={roomCode}
                  onChange={(event) => {
                    setRoomCode(event.target.value);
                    setMessage("");
                  }}
                  placeholder="e.g. 482 916"
                  maxLength={12}
                />

                <button
                  className="button button-primary"
                  type="submit"
                >
                  Join room →
                </button>
              </div>

              <p className="form-hint">
                Ask your host for the code to join their quiz.
              </p>

              {message && (
                <p className="form-message" role="status">
                  {message}
                </p>
              )}
            </form>
          ) : (
            <div className="host-panel">
              <div className="host-icon">✦</div>

              <div>
                <h3>Ready to lead the game?</h3>
                <p>
                  Create a quiz, invite your group,
                  and see the leaderboard update
                  as everyone plays.
                </p>
              </div>

              <a
                className="button button-primary"
                href="#get-started"
              >
                Continue as host →
              </a>

              {message && (
                <p className="form-message host-message">
                  {message}
                </p>
              )}
            </div>
          )}
        </div>
      </section>

      {/* How It Works */}
      <section className="steps-section" id="how-it-works">
        <div className="section-heading">
          <div className="eyebrow">THAT'S ALL IT TAKES</div>
          <h2>Three steps. One great time.</h2>
        </div>

        <div className="steps-grid">
          <article className="step-card">
            <div className="step-number">01</div>
            <div className="step-icon icon-lilac">⌁</div>
            <h3>Get your code</h3>
            <p>
              Your host shares a unique room code.
              Enter it to join the game.
            </p>
          </article>

          <article className="step-card">
            <div className="step-number">02</div>
            <div className="step-icon icon-peach">✎</div>
            <h3>Play in real time</h3>
            <p>
              Answer questions as they appear
              and keep an eye on the timer.
            </p>
          </article>

          <article className="step-card">
            <div className="step-number">03</div>
            <div className="step-icon icon-mint">♛</div>
            <h3>Climb the board</h3>
            <p>
              Earn points, check your score,
              and see who takes the top spot.
            </p>
          </article>
        </div>
      </section>

      {/* Features */}
      <section className="feature-band" id="features">
        <div>
          <div className="eyebrow">MORE THAN A QUIZ</div>

          <h2>
            Good energy.
            <br />
            <span>Great learning.</span>
          </h2>
        </div>

        <p>
          Whether it's a classroom, a team activity,
          or a get-together with friends, QuizLive
          makes it easy to bring people into the
          same game.
        </p>

        <a className="button button-light" href="#get-started">
          Try QuizLive →
        </a>
      </section>

      {/* Footer */}
      <footer className="footer">
        <a className="brand" href="/">
          <span className="brand-mark">Q</span>
          <span>
            Quiz<span className="brand-accent">Live</span>
          </span>
        </a>

        <p>Questions bring us together.</p>

        <span>© 2026 QuizLive. All rights reserved.</span>
      </footer>

    </main>
  );
}
