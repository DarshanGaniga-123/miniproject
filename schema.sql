CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  role ENUM('admin','student','coordinator','external') NOT NULL,
  login_id VARCHAR(100) NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_role_login (role, login_id),
  UNIQUE KEY uq_email (email)
);
CREATE TABLE IF NOT EXISTS students (
  user_id INT PRIMARY KEY,
  usn VARCHAR(15) NOT NULL UNIQUE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS coordinators (
  user_id INT PRIMARY KEY,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS external_students (
  user_id INT PRIMARY KEY,
  college VARCHAR(150) NOT NULL,
  phone VARCHAR(15) NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS password_resets (
  user_id INT PRIMARY KEY,
  otp_hash CHAR(64) NOT NULL,
  expires_at DATETIME NOT NULL,
  attempts INT NOT NULL DEFAULT 0,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS events (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(12) NOT NULL UNIQUE,
  coordinator_id INT NOT NULL,
  name VARCHAR(150) NOT NULL,
  description TEXT NOT NULL,
  type VARCHAR(40) NOT NULL,
  event_datetime DATETIME NOT NULL,
  end_datetime DATETIME NULL,
  venue VARCHAR(150) NOT NULL,
  max_participants INT NOT NULL,
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  results_published TINYINT(1) NOT NULL DEFAULT 0,
  allow_external TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (coordinator_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS registrations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  student_id INT NOT NULL,
  shortlisted TINYINT(1) NOT NULL DEFAULT 0,
  registered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_event_student (event_id, student_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS matches (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  round_name VARCHAR(60) NOT NULL,
  student_a INT NOT NULL,
  student_b INT NOT NULL,
  winner_id INT NOT NULL,
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_a) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (student_b) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (winner_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS event_results (
  id INT AUTO_INCREMENT PRIMARY KEY,
  event_id INT NOT NULL,
  position TINYINT NOT NULL,
  student_id INT NOT NULL,
  UNIQUE KEY uq_event_pos (event_id, position),
  UNIQUE KEY uq_event_stu (event_id, student_id),
  FOREIGN KEY (event_id) REFERENCES events(id) ON DELETE CASCADE,
  FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE
);
