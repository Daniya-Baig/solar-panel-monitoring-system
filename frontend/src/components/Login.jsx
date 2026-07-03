import React, { useState } from 'react';
import { Sun, Lock, User, Eye, EyeOff, AlertCircle, Zap } from 'lucide-react';
import { login } from '../api.js';

export default function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    try {
      const data = await login(username, password);
      onLoginSuccess(data.user);
    } catch (err) {
      setError(err.message || 'Login failed. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Animated background particles */}
      <div className="login-bg">
        <div className="login-bg__orb login-bg__orb--1" />
        <div className="login-bg__orb login-bg__orb--2" />
        <div className="login-bg__orb login-bg__orb--3" />
      </div>

      <div className="login-card">
        {/* Header */}
        <div className="login-card__header">
          <div className="login-card__icon">
            <Sun size={32} />
          </div>
          <h1 className="login-card__title">Solar Monitor</h1>
          <p className="login-card__subtitle">Real-Time Panel Analytics Dashboard</p>
        </div>

        {/* Stats mini bar */}
        <div className="login-card__stats">
          <div className="login-stat">
            <Zap size={14} />
            <span>12 Panels</span>
          </div>
          <div className="login-stat">
            <Sun size={14} />
            <span>Live Weather</span>
          </div>
          <div className="login-stat">
            <Lock size={14} />
            <span>Secured</span>
          </div>
        </div>

        {/* Error Message */}
        {error && (
          <div className="login-card__error">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Form */}
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="login-form__group">
            <label className="login-form__label" htmlFor="login-username">Username</label>
            <div className="login-form__input-wrapper">
              <User size={18} className="login-form__input-icon" />
              <input
                id="login-username"
                type="text"
                className="login-form__input"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
                autoFocus
                required
              />
            </div>
          </div>

          <div className="login-form__group">
            <label className="login-form__label" htmlFor="login-password">Password</label>
            <div className="login-form__input-wrapper">
              <Lock size={18} className="login-form__input-icon" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="login-form__input"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
              />
              <button
                type="button"
                className="login-form__toggle-pw"
                onClick={() => setShowPassword(!showPassword)}
                tabIndex={-1}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            className={`login-form__submit ${isLoading ? 'login-form__submit--loading' : ''}`}
            disabled={isLoading}
            id="login-submit-btn"
          >
            {isLoading ? (
              <span className="login-form__spinner" />
            ) : (
              <>
                <Lock size={16} />
                Sign In to Dashboard
              </>
            )}
          </button>
        </form>

        {/* Footer */}
        <div className="login-card__footer">
          <p>Username: <strong>solar</strong> &nbsp;|&nbsp; Password: <strong>solar@123</strong></p>
        </div>
      </div>
    </div>
  );
}
