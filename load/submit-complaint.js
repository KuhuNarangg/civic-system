/* eslint-disable */
// k6 load test for the Civic Reporter API.
//
// Run against a RUNNING stack (not part of CI):
//   BASE_URL=http://localhost:5000 \
//   CITIZEN_EMAIL=citizen@demo.gov CITIZEN_PASSWORD=Demo@12345 \
//   k6 run load/submit-complaint.js
//
// Measures the public list read and authenticated complaint submission under a
// ramping load, with thresholds on p95 latency and error rate.
import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate } from 'k6/metrics';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:5000';
const EMAIL = __ENV.CITIZEN_EMAIL || 'citizen@demo.gov';
const PASSWORD = __ENV.CITIZEN_PASSWORD || 'Demo@12345';

const errorRate = new Rate('errors');

export const options = {
  scenarios: {
    browse_and_report: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: [
        { duration: '30s', target: 20 },
        { duration: '1m', target: 20 },
        { duration: '30s', target: 0 }
      ]
    }
  },
  thresholds: {
    http_req_duration: ['p(95)<800'],
    errors: ['rate<0.05']
  }
};

// Each VU logs in once and reuses its access token.
export function setup() {
  const res = http.post(
    `${BASE_URL}/api/auth/login`,
    JSON.stringify({ email: EMAIL, password: PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } }
  );
  const token = res.status === 200 ? res.json('token') : null;
  return { token };
}

export default function (data) {
  // 1. Public, paginated list (no auth)
  const list = http.get(`${BASE_URL}/api/complaints?limit=20`);
  check(list, { 'list 200': (r) => r.status === 200 }) || errorRate.add(1);

  // 2. Authenticated submission (multipart, no image)
  if (data.token) {
    const form = {
      title: `Load test pothole ${__VU}-${__ITER}`,
      description: 'Submitted by the k6 load test.',
      category: 'auto',
      latitude: '12.97',
      longitude: '77.59'
    };
    const submit = http.post(`${BASE_URL}/api/complaints`, form, {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    // 429 is expected: the per-user daily submission limit. Not a server error.
    check(submit, { 'submit 201 or rate-limited': (r) => r.status === 201 || r.status === 429 }) ||
      errorRate.add(1);
  }

  sleep(1);
}
