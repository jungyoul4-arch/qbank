-- ============================================================
-- 선생님 계정 시드 데이터
-- 비밀번호: admin1234, math1234, korean1234, english1234
-- ============================================================

INSERT INTO teachers (id, name, subject, login_id, password_hash, role) VALUES
  (1, '김원장', '수학', 'admin', '$2b$10$Z7/HssHjDeUxXrQX0OWVzeZiUJvxHUKJ.P//xq.Ko6LWCq9L3Auhe', 'admin'),
  (2, '박수학', '수학', 'math01', '$2b$10$QY0OeZQ.X9i4v6BkoAJo9.WvRRBQEM5Ev.73RvsNcoQcncu.0gpre', 'teacher'),
  (3, '이국어', '국어', 'korean01', '$2b$10$P/wJxYghrtplkiB2g8hYHeBj/eLx6qhTH9n8zmdeCe8wlXj9m9ySu', 'teacher'),
  (4, '최영어', '영어', 'english01', '$2b$10$4CeSeQziaf650OEmu8ieRe7aoQv/RxGkhUbahAYA6WiYcJOFemKYy', 'teacher');
