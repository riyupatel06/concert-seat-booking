import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate(from, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  const fillDemoUser = () => {
    setEmail('demo@concert.com');
    setPassword('password123');
  };

  return (
    <div className="card auth-card">
      <h1 style={{ marginBottom: 6 }}>Login</h1>
      <p style={{ color: 'var(--muted)', marginBottom: 18 }}>
        Sign in to hold seats and book concert tickets.
      </p>

      {error && <div className="alert alert-error">{error}</div>}

      <form onSubmit={handleSubmit}>
        <div className="form-group">
          <label>Email</label>
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            placeholder="you@example.com"
          />
        </div>
        <div className="form-group">
          <label>Password</label>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            placeholder="••••••"
          />
        </div>

        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary"
          style={{ width: '100%' }}
        >
          {loading ? 'Signing in...' : 'Login'}
        </button>
      </form>

      <button
        type="button"
        onClick={fillDemoUser}
        className="btn btn-outline"
        style={{ width: '100%', marginTop: 10 }}
      >
        Use Demo Account (demo@concert.com)
      </button>

      <p style={{ marginTop: 16, fontSize: '0.9rem', textAlign: 'center', color: 'var(--muted)' }}>
        Don&apos;t have an account?{' '}
        <Link to="/register" style={{ color: 'var(--primary)', fontWeight: 600 }}>
          Register
        </Link>
      </p>
    </div>
  );
}
