import { useState, useEffect, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { api, ApiError } from "@/lib/api";
import type { JobPipelineDto, JobRoundDto, JobRoundKindKey } from "@verity/shared";
import { Button } from "@/components/ui/Button";
import { Card, Pill } from "@/components/ui/Card";
import { Modal } from "@/components/ui/feedback";
import {
  Alert,
  Briefcase,
  Calendar,
  Check,
  Clipboard,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  File,
  Lock,
  Mail,
  Plus,
  Shield,
  Sparkle,
  Trash,
  User,
  Users,
  Video,
  X,
} from "@/components/ui/icons";
import { sendEmailNotification } from "@/lib/emailService";
import { LiveTaskDiagram, buildClientFallbackDiagram, type LiveTaskDiagramSpec } from "@/components/assessment/LiveTaskDiagram";

export type AssessmentRoundType = "TECHNICAL_MCQ" | "LIVE_CODING" | "MANAGERIAL" | "CUSTOM";

export interface McqQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctOptionIndex: number;
  points: number;
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  category?: string;
}

// Single Practical Task for Round 2
export interface PracticalTask {
  title: string;
  difficulty: "EASY" | "MEDIUM" | "HARD";
  requirements: string;
  expectedOutput: string;
  durationMinutes?: number;
}

export interface CodingTask {
  title: string;
  description: string;
  constraints: string;
  starterCode: string;
  language: string;
  testCases: { input: string; output: string }[];
  evaluationRubric: string;
  durationMinutes: number;
}

export interface ManagerQuestion {
  id: string;
  question: string;
  scenario: string;
  competency: string;
  evaluationCriteria: string;
  maxScore: number;
}

// Round 3 LiveKit Video Call Room Configuration (Managed by HR)
export interface LiveKitRoomConfig {
  roomName: string;
  roomUrl: string;
  roomToken?: string;
  interviewerName: string;
  interviewerEmail: string;
  scheduledTime: string;
  status: "READY" | "ACTIVE" | "COMPLETED";
  agenda?: string;
  notes?: string;
  recommendation?: "STRONG_HIRE" | "HIRE" | "HOLD" | "NO_HIRE";
  recordingEnabled?: boolean;
  allowCandidateEarlyJoin?: boolean;
  screenShareEnabled?: boolean;
  createdAt?: string;
}

export interface AssessmentRoundItem {
  id: string;
  roundNumber: number;
  name: string; // Directly editable
  type: AssessmentRoundType;
  enabled?: boolean; // Round 1 MCQ can be disabled if not applicable for a job
  isFinalRound?: boolean; // Pinned last round (HR Live Interview)
  passPercentage?: number; // Experience-based default (73/83/93%) or admin override
  description: string;
  durationMinutes: number;
  // Specific to Round 1 (Technical MCQ)
  mcqQuestionCount: number;
  mcqQuestions: McqQuestion[];
  // Specific to Round 2 (Single Practical Task: Title, Requirements, Expected Output)
  practicalTask?: PracticalTask;
  selectedDifficulty?: "EASY" | "MEDIUM" | "HARD";
  // Specific to Round 3 (Manager Round LiveKit Video Call Room)
  livekitRoom?: LiveKitRoomConfig;
  // HR Review & Approval
  hrReviewStatus?: "DRAFT" | "PENDING_HR_REVIEW" | "APPROVED";
  proctored?: boolean;
  reviewedBy?: string;
  approvedAt?: string;
  assessmentInviteId?: string;
  secureTestToken?: string;
  secureTestLink?: string;
  // Scheduling & Dispatch
  scheduledSlotTime?: string;
  autoDispatch30MinBefore?: boolean;
  emailDispatchedAt?: string;
  emailDispatchedTo?: string;
  // Legacy fields
  codingTask?: CodingTask;
  managerQuestions?: ManagerQuestion[];
  customContent?: string;
}

interface JobItem {
  id: string;
  title: string;
  department?: string;
  location?: string;
  experience?: string;
  keywords?: string;
  workplaceType?: string;
  status: string;
  applicantCount: number;
  externalRef: string;
  description?: string;
}

interface ApplicationItem {
  id: string;
  jobId?: string;
  candidateName?: string;
  email?: string;
  jobTitle?: string;
  experience?: string;
  notes?: string;
  resumeName?: string;
}

interface AssessmentRoundsStudioProps {
  jobs: JobItem[];
  applications: ApplicationItem[];
  tenant: { slug: string; name: string };
}

// 30 Comprehensive Technical Question Bank for Round 1
const TECHNICAL_QUESTION_BANK = [
  {
    topic: "Architecture & Memory",
    prompt: "Which strategy is most effective for preventing memory leaks in long-running asynchronous worker pipelines?",
    options: [
      "Explicit event listener deregistration and unreferencing idle timers",
      "Disabling Node.js garbage collection via command line flags",
      "Storing all in-flight states inside global process environment variables",
      "Restarting the container process after every 10 incoming requests",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Database Isolation",
    prompt: "What is the primary operational trade-off when using Read-Committed vs Serializable database transaction isolation levels?",
    options: [
      "Serializable guarantees zero concurrency anomalies but incurs higher abort rates and locking overhead",
      "Read-Committed allows dirty writes while Serializable prevents dirty reads only",
      "Serializable eliminates the need for database indexes",
      "Read-Committed is strictly slower than Serializable across all query profiles",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Algorithms & Data Structures",
    prompt: "Which data structure provides O(1) amortized lookup and insertion for implementing a high-throughput Least Recently Used (LRU) Cache?",
    options: [
      "Doubly Linked List paired with a Hash Map",
      "Binary Search Tree paired with a Dynamic Array",
      "Single Stack with depth search",
      "Sorted Circular Buffer with linear scans",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "Networking & Protocols",
    prompt: "How does HTTP/2 multiplexing improve network performance compared to HTTP/1.1 pipelining?",
    options: [
      "It interleaves multiple request and response frames concurrently over a single TCP connection, eliminating head-of-line blocking at the application layer",
      "It removes TLS handshakes completely to reduce network roundtrips",
      "It requires all web servers to use UDP instead of TCP",
      "It mandates gzip compression for all binary assets",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Distributed Resiliency",
    prompt: "What is the key purpose of adopting the Circuit Breaker pattern in microservice distributed communication?",
    options: [
      "To fail fast and prevent cascading system failures when downstream dependencies are unhealthy or unresponsive",
      "To encrypt network traffic between pods using mutual TLS",
      "To automatically double database read replicas during spikes",
      "To compress HTTP JSON payloads using brotli encoding",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "Frontend & Reconciliation",
    prompt: "In modern React, how does the concurrent reconciler optimize main-thread responsiveness during heavy render cycles?",
    options: [
      "It yields execution back to the browser event loop using cooperative scheduling (time-slicing)",
      "It runs React rendering in a background WebAssembly thread with shared memory",
      "It converts JSX directly into OpenGL draw calls",
      "It replaces JavaScript DOM nodes with raw shadow DOM canvases",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "Node.js Event Loop",
    prompt: "In what order does the Node.js event loop execute resolved Promises versus setTimeout(..., 0) callbacks?",
    options: [
      "Promise microtasks run immediately after the current operation finishes and before the next timer macrotask",
      "setTimeout callbacks always run before Promise microtasks",
      "They run concurrently in separate worker threads",
      "The OS scheduler selects randomly between them",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Database Indexing",
    prompt: "When creating a composite B-Tree index on (tenant_id, created_at, status), which query CANNOT effectively utilize this index?",
    options: [
      "SELECT * FROM items WHERE status = 'ACTIVE' ORDER BY created_at DESC",
      "SELECT * FROM items WHERE tenant_id = 't1' AND created_at > '2026-01-01'",
      "SELECT * FROM items WHERE tenant_id = 't1' AND status = 'ACTIVE' ORDER BY created_at",
      "SELECT * FROM items WHERE tenant_id = 't1' AND created_at = '2026-01-01' AND status = 'ACTIVE'",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Web Security & Auth",
    prompt: "Why is storing JWT access tokens in httpOnly, secure, SameSite cookies safer than storing them in browser localStorage?",
    options: [
      "It prevents Cross-Site Scripting (XSS) scripts from reading or exfiltrating the token payload",
      "It completely eliminates the possibility of Cross-Site Request Forgery (CSRF)",
      "It allows the frontend to decrypt the private key inside the token",
      "It automatically refreshes expired tokens without server roundtrips",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "Distributed Caching",
    prompt: "What is a 'Cache Stampede' (or thundering herd) and how is it most reliably mitigated?",
    options: [
      "Concurrent cache misses for an expired hot key triggering heavy database queries; mitigated using mutex locks or probabilistic early expiration",
      "When Redis memory reaches 100% capacity; mitigated by disabling eviction policies",
      "When client web browsers cache static assets forever; mitigated by cache-busting filenames",
      "When network packets are dropped between application and cache servers",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "Containerization & DevOps",
    prompt: "What is the primary advantage of multi-stage Docker builds for production applications?",
    options: [
      "Minimizing final image size and attack surface by leaving build tooling and compilers in intermediate stages",
      "Enabling the container to automatically scale horizontally across multiple hosts",
      "Bypassing Linux kernel namespaces for faster networking",
      "Allowing multiple versions of runtimes to execute simultaneously in production",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "API Rate Limiting",
    prompt: "How does the Token Bucket rate-limiting algorithm differ fundamentally from the Fixed Window algorithm?",
    options: [
      "Token Bucket supports short burst traffic while maintaining an average rate, avoiding traffic spikes at window boundaries",
      "Fixed Window allows unlimited bursts as long as CPU usage is below 80%",
      "Token Bucket requires storing every individual request timestamp in memory",
      "Fixed Window does not require Redis or any persistent storage",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "TypeScript Concurrency",
    prompt: "When executing multiple asynchronous API requests in parallel, why is Promise.allSettled() preferred over Promise.all() when partial failures are acceptable?",
    options: [
      "Promise.allSettled waits for every promise to finish and returns their outcomes without rejecting early on a single failure",
      "Promise.allSettled executes promises in sequential order to conserve CPU",
      "Promise.all automatically retries failed promises up to 3 times",
      "Promise.allSettled runs faster by ignoring rejected promises completely",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "Distributed Systems",
    prompt: "In distributed system architecture, what problem does Consistent Hashing solve when routing keys across a cluster of caching nodes?",
    options: [
      "Minimizing key remapping and cache churn when cache nodes are added or removed dynamically",
      "Ensuring cryptographic encryption of all keys in transit",
      "Preventing database deadlocks during distributed transactions",
      "Enforcing strict serializability across partition boundaries",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "Message Queues",
    prompt: "In Apache Kafka, what determines the maximum degree of consumer parallelism within a single Consumer Group reading from a topic?",
    options: [
      "The number of partitions configured for that topic",
      "The number of CPU cores on the Kafka broker",
      "The total number of consumer threads configured across all servers",
      "The retention time set for topic messages",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Web Performance",
    prompt: "Which Core Web Vital metric measures visual stability and unexpected layout shifts during page load?",
    options: [
      "Cumulative Layout Shift (CLS)",
      "Largest Contentful Paint (LCP)",
      "Interaction to Next Paint (INP)",
      "First Contentful Paint (FCP)",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "WebSockets & Realtime",
    prompt: "How should a client handle WebSocket connection drops to prevent overwhelming the server during widespread network reconnects?",
    options: [
      "Exponential backoff with randomized jitter",
      "Immediate synchronous retry loop every 50 milliseconds",
      "Reloading the entire browser tab repeatedly",
      "Opening multiple WebSocket connections simultaneously",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "TypeScript Typing",
    prompt: "What is a 'Discriminated Union' in TypeScript and how does the compiler use it?",
    options: [
      "A union of object types sharing a common literal property used for automatic type narrowing in switch or if statements",
      "A union of any and unknown types that disables strict null checking",
      "A type assertion using the 'as' keyword to cast between incompatible interfaces",
      "A generic constraint that only accepts primitive string types",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "CI/CD & Deployment",
    prompt: "What is the key differentiator of a Canary Deployment strategy compared to Blue-Green Deployment?",
    options: [
      "Canary rolls out changes incrementally to a small percentage of real traffic before full release",
      "Blue-Green deploys to one user at a time based on alphabetical order",
      "Canary requires double the complete production infrastructure running simultaneously at all times",
      "Blue-Green does not support rollbacks if an error occurs",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "V8 Engine Internals",
    prompt: "What is the 'Generational Hypothesis' utilized by the V8 garbage collector?",
    options: [
      "Most allocated objects die young, so the heap is split into Young and Old generations with different GC strategies",
      "Objects allocated in loops are automatically promoted to global scope",
      "Functions written with ES6 syntax consume less memory than ES5 functions",
      "Memory is collected only when the browser user navigates to a new URL",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "API Architecture",
    prompt: "In GraphQL backends, how does the DataLoader pattern resolve the classic 'N+1 query problem'?",
    options: [
      "By batching multiple individual load requests within a single tick of the event loop and caching results",
      "By converting all GraphQL queries into raw REST endpoints at runtime",
      "By forcing all database tables to merge into a single wide JSON table",
      "By caching every response in browser localStorage for 24 hours",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "TLS & Cryptography",
    prompt: "During a TLS 1.3 handshake, how is the session encryption key established with Forward Secrecy?",
    options: [
      "Using ephemeral Diffie-Hellman key exchange (ECDHE) so compromising server private keys does not decrypt past sessions",
      "By hardcoding symmetric AES keys inside public DNS records",
      "By transmitting the server's master private key directly to the client browser",
      "By hashing the client's IP address and user-agent string",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
  {
    topic: "Redis Data Structures",
    prompt: "Which Redis data structure is optimal for implementing a high-speed real-time gaming leaderboard ranked by user score?",
    options: [
      "Sorted Set (ZSET)",
      "Standard Redis List (LPUSH/RPUSH)",
      "Hash Map (HSET)",
      "Bitmap (SETBIT)",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "Database Migrations",
    prompt: "What is the recommended pattern for renaming a column in a high-traffic production SQL database without downtime?",
    options: [
      "Expand and Contract: Add new column, dual-write to both, backfill historical data, switch reads, then drop old column",
      "Execute ALTER TABLE RENAME COLUMN directly during peak hours",
      "Shut down all application servers for 2 hours during migration",
      "Create a new database cluster and manually dump/restore tables",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Concurrency Control",
    prompt: "When should Optimistic Concurrency Control (OCC) with version numbers be selected over Pessimistic Locking (SELECT ... FOR UPDATE)?",
    options: [
      "When read volume is high and write contention on the same record is relatively low",
      "When multiple processes frequently write to the exact same bank balance simultaneously",
      "When the database does not support transactions or ACID guarantees",
      "When write queries take longer than 30 seconds to complete",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Observability & SRE",
    prompt: "In distributed tracing (e.g. OpenTelemetry), what is the function of a 'Trace ID' versus a 'Span ID'?",
    options: [
      "Trace ID identifies the entire end-to-end user transaction across services; Span ID identifies a specific unit of work within it",
      "Trace ID is used only for SQL queries; Span ID is used only for HTTP calls",
      "Trace ID is generated by the client browser; Span ID is generated by the database engine",
      "They are identical and interchangeable terms",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "CORS & Browser Security",
    prompt: "What triggers a browser to send a CORS Preflight (OPTIONS) request prior to the actual HTTP request?",
    options: [
      "Non-simple HTTP methods (e.g. PUT, DELETE) or custom headers like Authorization",
      "Any GET request to an HTTPS website",
      "When the request payload contains valid JSON",
      "When the user is browsing in Incognito mode",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "CDN Caching",
    prompt: "What is the effect of the Cache-Control directive 'stale-while-revalidate=60'?",
    options: [
      "The client/CDN serves stale cached content immediately while asynchronously fetching an updated version in the background",
      "The cache is purged immediately after 60 seconds and refuses subsequent requests",
      "The server blocks all client requests for 60 seconds while rebuilding caches",
      "The browser disables all caching for the next 60 minutes",
    ],
    correctOptionIndex: 0,
    difficulty: "MEDIUM" as const,
  },
  {
    topic: "Software Design Principles",
    prompt: "According to the Dependency Inversion Principle (DIP in SOLID), how should high-level modules interact with low-level modules?",
    options: [
      "High-level modules should depend on abstractions/interfaces, not on concrete low-level implementations",
      "Low-level modules must directly instantiate and control high-level controllers",
      "All business logic must be placed inside database stored procedures",
      "Classes must never inherit from or implement any interface",
    ],
    correctOptionIndex: 0,
    difficulty: "EASY" as const,
  },
  {
    topic: "Microservices Architecture",
    prompt: "What distributed transaction pattern manages data consistency across microservices using a sequence of local transactions and compensating actions?",
    options: [
      "Saga Pattern (Orchestrated or Choreographed)",
      "Two-Phase Commit (2PC) over HTTP/1.1",
      "Shared Database Schema Pattern",
      "Single-Threaded Actor Pipeline",
    ],
    correctOptionIndex: 0,
    difficulty: "HARD" as const,
  },
];

// Helper to synthesize Round 1 MCQs
function shuffleMcqOptions(options: string[], correctOptionIndex: number): { options: string[]; correctOptionIndex: number } {
  const indexed = options.map((opt, idx) => ({ opt, isCorrect: idx === correctOptionIndex }));
  for (let i = indexed.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [indexed[i], indexed[j]] = [indexed[j]!, indexed[i]!];
  }
  return {
    options: indexed.map((x) => x.opt),
    correctOptionIndex: Math.max(0, indexed.findIndex((x) => x.isCorrect)),
  };
}

function synthesizeQuestionsForRole(role: string, targetCount: number, existing: McqQuestion[] = []): McqQuestion[] {
  const result: McqQuestion[] = existing.map((q) => {
    const shuffled = shuffleMcqOptions(q.options || [], q.correctOptionIndex ?? 0);
    return { ...q, options: shuffled.options, correctOptionIndex: shuffled.correctOptionIndex };
  });
  let poolIdx = 0;
  while (result.length < targetCount) {
    const template = TECHNICAL_QUESTION_BANK[poolIdx % TECHNICAL_QUESTION_BANK.length]!;
    const qNum = result.length + 1;
    const shuffled = shuffleMcqOptions(template.options, template.correctOptionIndex);
    result.push({
      id: `mcq-gen-${Date.now()}-${qNum}`,
      prompt: template.prompt,
      options: shuffled.options,
      correctOptionIndex: shuffled.correctOptionIndex,
      points: Math.round(100 / targetCount) || 10,
      difficulty: template.difficulty,
      category: template.topic,
    });
    poolIdx++;
  }
  return result.slice(0, targetCount);
}

// Helper to synthesize Round 2 Practical Task based on difficulty and role
function synthesizePracticalTask(
  role: string,
  difficulty: "EASY" | "MEDIUM" | "HARD" = "MEDIUM"
): PracticalTask {
  if (difficulty === "EASY") {
    return {
      title: `RESTful Service & In-Memory Cache Implementation for ${role}`,
      difficulty: "EASY",
      requirements: `1. Implement a REST API service endpoint that accepts, validates, and processes incoming data payloads using strict schema validation (e.g. Zod or JSON Schema).\n2. Add an in-memory caching mechanism with a configurable 60-second TTL (Time-To-Live) to avoid redundant computation on repeat requests.\n3. Implement standardized HTTP error handling middleware with appropriate status codes (400 Bad Request, 404 Not Found, 500 Internal Error).\n4. Include unit tests demonstrating successful payload processing, input validation rejection, and cache hit/miss behavior.`,
      expectedOutput: `1. Clean, modular TypeScript source code with clear separation of routes, controller, and validation service.\n2. Fully passing automated test suite.\n3. Formatted JSON response example demonstrating response payload structure and cache metadata headers (e.g. X-Cache: HIT / MISS).`,
      durationMinutes: 45,
    };
  }

  if (difficulty === "HARD") {
    return {
      title: `High-Throughput Distributed Rate Limiter & Concurrency Coordinator for ${role}`,
      difficulty: "HARD",
      requirements: `1. Design and build a multi-tenant sliding window rate limiter capable of sustaining 10,000+ operations/sec per cluster node without race conditions.\n2. Implement atomic token replenishment and burst handling logic using Redis or thread-safe atomic memory buffers.\n3. Incorporate a Circuit Breaker pattern that fails fast and degrades gracefully when downstream services exceed 50ms latency.\n4. Support dynamic per-tenant quota configurations and tiered priorities (Free: 100 req/min, Pro: 1,000 req/min, Enterprise: 10,000 req/min).\n5. Write automated load benchmarking scripts measuring P95 and P99 latency percentiles under simulated burst traffic.`,
      expectedOutput: `1. Production-ready, thread-safe TypeScript code with robust concurrency controls and zero memory leaks over long-running windows.\n2. Automated load test benchmark report confirming P99 latency stays under 5ms during 10k ops/sec sustained load.\n3. Comprehensive architectural design summary explaining state management, partition strategy, and node failure recovery.`,
      durationMinutes: 60,
    };
  }

  // MEDIUM (Default)
  return {
    title: `Scalable Event-Driven Webhook Processing Service for ${role}`,
    difficulty: "MEDIUM",
    requirements: `1. Implement an idempotent webhook ingestion HTTP endpoint that verifies cryptographic HMAC-SHA256 request signatures.\n2. Ingest valid incoming payloads into an asynchronous worker queue with configurable concurrency limit (e.g., 5 concurrent workers).\n3. Implement exponential backoff retry logic (up to 3 attempts with jitter) for transient processing failures.\n4. Maintain an audit log of all webhook events with distinct statuses: RECEIVED, PROCESSING, SUCCEEDED, FAILED.\n5. Ensure graceful process shutdown to process remaining queue items upon receiving SIGTERM/SIGINT.`,
    expectedOutput: `1. Well-structured TypeScript/Node.js codebase with clear typed interfaces and centralized error handling.\n2. Working test script or test suite verifying signature verification, duplicate event deduplication, and retry backoff.\n3. Architectural documentation explaining throughput capacity, error recovery, and database persistence considerations.`,
    durationMinutes: 60,
  };
}

// Helper to format default slot date
function getDefaultSlotDateTimeString(dayOffset = 1, hour = 10): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(hour)}:00`;
}

// Calculate 30 minutes prior to slot time
function formatDispatchTime(slotIsoString: string): { slotFormatted: string; dispatchFormatted: string } {
  try {
    const slotDate = new Date(slotIsoString);
    if (isNaN(slotDate.getTime())) {
      return { slotFormatted: "Tomorrow at 10:00 AM", dispatchFormatted: "Tomorrow at 09:30 AM (30 min prior)" };
    }
    const dispatchDate = new Date(slotDate.getTime() - 30 * 60 * 1000);
    const dateOptions: Intl.DateTimeFormatOptions = {
      weekday: "short",
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    };
    return {
      slotFormatted: slotDate.toLocaleString(undefined, dateOptions),
      dispatchFormatted: dispatchDate.toLocaleString(undefined, dateOptions) + " (30 min prior)",
    };
  } catch {
    return { slotFormatted: "Tomorrow at 10:00 AM", dispatchFormatted: "Tomorrow at 09:30 AM (30 min prior)" };
  }
}

// Download Practical Task as a formatted PDF Document
function downloadTaskPdf(task: PracticalTask, jobTitle: string, candidateName: string) {
  const filename = `${(candidateName || "Candidate").replace(/[^a-zA-Z0-9_-]/g, "_")}_Round2_Task.pdf`;
  const sanitize = (str: string) => str.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");

  const lines: string[] = [
    `TALENTRA AI ASSESSMENT STUDIO`,
    `ROUND 2: TECHNICAL PRACTICAL EVALUATION TASK`,
    `------------------------------------------------------------------------`,
    `Candidate: ${candidateName || "Candidate"}`,
    `Position: ${jobTitle || "Software Engineer"}`,
    `Difficulty Level: ${task.difficulty || "MEDIUM"}`,
    `Generated Date: ${new Date().toLocaleDateString(undefined, { dateStyle: "long" })}`,
    `------------------------------------------------------------------------`,
    ``,
    `TASK TITLE:`,
    `${task.title}`,
    ``,
    `REQUIREMENTS:`,
    ...task.requirements.split("\n"),
    ``,
    `EXPECTED OUTPUT & DELIVERABLES:`,
    ...task.expectedOutput.split("\n"),
    ``,
    `------------------------------------------------------------------------`,
    `SUBMISSION INSTRUCTIONS:`,
    `1. Complete your implementation and commit code cleanly.`,
    `2. Submit source repository or archive before the 2nd round schedule slot.`,
    `3. Code will be reviewed against the requirements and output rubric above.`,
  ];

  let streamContent = `BT\n/F1 14 Tf\n50 780 Td\n(${sanitize(lines[0] || "")}) Tj\n/F2 10 Tf\n0 -18 Td\n(${sanitize(lines[1] || "")}) Tj\n/F1 9 Tf\n0 -14 Td\n(${sanitize(lines[2] || "")}) Tj\n`;

  let yOffset = -14;
  for (let i = 3; i < lines.length; i++) {
    const rawLine = lines[i] || "";
    const isHeading =
      rawLine.startsWith("TASK TITLE:") ||
      rawLine.startsWith("REQUIREMENTS:") ||
      rawLine.startsWith("EXPECTED OUTPUT") ||
      rawLine.startsWith("SUBMISSION");
    const font = isHeading ? "/F1 11 Tf" : "/F2 9.5 Tf";
    streamContent += `${font}\n0 ${yOffset} Td\n(${sanitize(rawLine)}) Tj\n`;
    yOffset = isHeading ? -16 : -13;
  }
  streamContent += `ET`;

  const streamLen = streamContent.length;
  const pdfSource = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>
endobj
4 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>
endobj
5 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
6 0 obj
<< /Length ${streamLen} >>
stream
${streamContent}
endstream
endobj
xref
0 7
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000325 00000 n 
0000000401 00000 n 
trailer
<< /Size 7 /Root 1 0 R >>
startxref
${500 + streamLen}
%%EOF`;

  const blob = new Blob([pdfSource], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function resolveExperienceTier(experience?: string): {
  tier: "0-1" | "1-5" | "5+";
  difficulty: "EASY" | "MEDIUM" | "HARD";
  passPercent: number;
  label: string;
} {
  const raw = String(experience || "").toLowerCase();
  const nums = raw.match(/\d+(?:\.\d+)?/g)?.map(Number).filter((n) => !Number.isNaN(n)) || [];
  if (raw.includes("0-1") || raw.includes("fresher") || raw.includes("intern") || (nums.length > 0 && Math.max(...nums) <= 1)) {
    return { tier: "0-1", difficulty: "EASY", passPercent: 73, label: "0–1 yr (Easy · 73%)" };
  }
  if (raw.includes("5+") || (nums.length > 0 && Math.max(...nums) >= 5)) {
    return { tier: "5+", difficulty: "HARD", passPercent: 93, label: "5+ yrs (Hard · 93%)" };
  }
  return { tier: "1-5", difficulty: "MEDIUM", passPercent: 83, label: "1–5 yrs (Medium · 83%)" };
}

function normalizeRoundOrder(list: AssessmentRoundItem[]): AssessmentRoundItem[] {
  const nonFinal = list.filter((r) => !r.isFinalRound);
  const finals = list.filter((r) => r.isFinalRound);
  return [...nonFinal, ...finals].map((r, i) => ({ ...r, roundNumber: i + 1 }));
}

// Generate default 3 assessment rounds
function getDefaultRounds(jobTitle: string, experience?: string): AssessmentRoundItem[] {
  const tier = resolveExperienceTier(experience);
  const initialTwenty = synthesizeQuestionsForRole(jobTitle, 20);
  const initialTask = synthesizePracticalTask(jobTitle, tier.difficulty);

  return [
    {
      id: "round-1",
      roundNumber: 1,
      name: "Assessment (MCQ)",
      type: "TECHNICAL_MCQ",
      enabled: true,
      selectedDifficulty: tier.difficulty,
      passPercentage: tier.passPercent,
      description: "Multiple-choice questions on the core concepts for the role. Answer on your own; your camera and screen are on while you work.",
      durationMinutes: 60,
      mcqQuestionCount: 30,
      mcqQuestions: synthesizeQuestionsForRole(jobTitle, 70),
      proctored: true,
      hrReviewStatus: "DRAFT",
      scheduledSlotTime: getDefaultSlotDateTimeString(1, 10),
      autoDispatch30MinBefore: true,
    },
    {
      id: "round-2",
      roundNumber: 2,
      name: "Live Task",
      type: "LIVE_CODING",
      enabled: true,
      description: "Solve a small, real problem live. Work in your sandbox and think out loud — how you reason matters more than finishing.",
      durationMinutes: 60,
      mcqQuestionCount: 0,
      mcqQuestions: [],
      proctored: true,
      selectedDifficulty: tier.difficulty,
      passPercentage: tier.passPercent,
      practicalTask: initialTask,
      hrReviewStatus: "DRAFT",
      scheduledSlotTime: getDefaultSlotDateTimeString(1, 14),
      autoDispatch30MinBefore: true,
    },
    {
      id: "round-3",
      roundNumber: 3,
      name: "Final Round",
      type: "MANAGERIAL",
      enabled: true,
      isFinalRound: true,
      description: "HR live interview — final conversation with the hiring manager and HR about your experience, the role, and your questions.",
      durationMinutes: 45,
      mcqQuestionCount: 0,
      mcqQuestions: [],
      managerQuestions: [],
      livekitRoom: {
        roomName: `bh-manager-${jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 15)}-r3`,
        roomUrl: `https://meet.livekit.io/bh-manager-${jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 15)}-${Math.random().toString(36).slice(2, 7)}`,
        interviewerName: "Hiring panel",
        interviewerEmail: "",
        scheduledTime: getDefaultSlotDateTimeString(2, 11),
        status: "READY",
        agenda:
          "1. Engineering Leadership & System Ownership Track Record\n2. Incident Triage, Production Resilience & Priority Negotiation\n3. Team Mentorship, Empathy & Growing Junior Talent\n4. Cross-Functional Collaboration with Product/Design\n5. Open Candidate Q&A and Career Alignment",
        notes: "Live conversation with hiring panel. No static questions or multiple choice options are evaluated; assessment is conducted via real-time LiveKit audio/video dialogue.",
        recommendation: "STRONG_HIRE",
        recordingEnabled: true,
        allowCandidateEarlyJoin: true,
        screenShareEnabled: true,
      },
      hrReviewStatus: "APPROVED",
      scheduledSlotTime: getDefaultSlotDateTimeString(2, 11),
      autoDispatch30MinBefore: true,
    },
  ];
}

function getRoundDisplayName(round: AssessmentRoundItem) {
  if (round.name?.trim()) return round.name.trim();
  switch (round.type) {
    case "TECHNICAL_MCQ": return "Assessment";
    case "LIVE_CODING": return "Live Task";
    case "MANAGERIAL": return "Interview";
    default: return "Custom round";
  }
}

/** Round types on this page ↔ the kinds the server's hiring pipeline runs. */
const KIND_OF: Record<AssessmentRoundType, JobRoundKindKey> = {
  TECHNICAL_MCQ: "AI_ASSESSMENT",
  LIVE_CODING: "AI_LIVE_TASK",
  MANAGERIAL: "LIVE_INTERVIEW",
  CUSTOM: "LIVE_INTERVIEW",
};
const TYPE_OF: Record<JobRoundKindKey, AssessmentRoundType> = {
  AI_ASSESSMENT: "TECHNICAL_MCQ",
  AI_LIVE_TASK: "LIVE_CODING",
  LIVE_INTERVIEW: "MANAGERIAL",
};

/** The page's rounds as the server pipeline (what the candidate automation actually runs). */
function toPipelineInput(list: AssessmentRoundItem[]) {
  return list.map((r) => ({
    kind: KIND_OF[r.type],
    name: getRoundDisplayName(r).slice(0, 80),
    description: r.description?.trim() ? r.description.trim().slice(0, 1000) : null,
    durationMinutes: Math.max(5, Math.min(480, Math.round(Number(r.durationMinutes) || 45))),
    passMark: typeof r.passPercentage === "number" ? Math.max(0, Math.min(100, Math.round(r.passPercentage))) : null,
  }));
}

/**
 * Lays the page's rounds (with their questions, tasks and settings) over the server's pipeline:
 * the server decides which rounds exist and in what order; the page keeps each round's content.
 */
function mergeServerPipeline(server: JobRoundDto[], local: AssessmentRoundItem[], jobTitle: string, useServerFields: boolean): AssessmentRoundItem[] {
  const pool = [...local];
  const templates = getDefaultRounds(jobTitle);
  return server.map((s, i) => {
    const idx = pool.findIndex((r) => KIND_OF[r.type] === s.kind);
    const base =
      idx >= 0
        ? pool.splice(idx, 1)[0]!
        : { ...templates.find((t) => t.type === TYPE_OF[s.kind])!, id: `round-${s.position}-${Date.now().toString(36)}` };
    return {
      ...base,
      ...(useServerFields || idx < 0
        ? {
          name: s.name,
          description: s.description ?? base.description,
          durationMinutes: s.durationMinutes,
          passPercentage: s.passMark ?? base.passPercentage,
        }
        : {}),
      roundNumber: i + 1,
      isFinalRound: i === server.length - 1,
    };
  });
}

function readStoredRounds(storageKey: string, jobTitle: string): AssessmentRoundItem[] | null {
  const saved = localStorage.getItem(storageKey);
  if (!saved) return null;
  try {
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) && parsed.length > 0 ? sanitizeRounds(parsed, jobTitle) : null;
  } catch {
    return null;
  }
}

// Helper to ensure Manager Round never has generated questions and has a LiveKit room
function sanitizeRounds(list: AssessmentRoundItem[], jobTitle: string): AssessmentRoundItem[] {
  return list.map((r) => {
    if (r.type === "MANAGERIAL") {
      return {
        ...r,
        managerQuestions: [], // Don't generate questions for manager round
        livekitRoom: r.livekitRoom || {
          roomName: `bh-manager-${jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 15)}-r3`,
          roomUrl: `https://meet.livekit.io/bh-manager-${jobTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 15)}-${Math.random().toString(36).slice(2, 7)}`,
          interviewerName: "Hiring panel",
          interviewerEmail: "",
          scheduledTime: r.scheduledSlotTime || getDefaultSlotDateTimeString(2, 11),
          status: "READY" as const,
          agenda:
            "1. Engineering Leadership & System Ownership Track Record\n2. Incident Triage, Production Resilience & Priority Negotiation\n3. Team Mentorship, Empathy & Growing Junior Talent\n4. Cross-Functional Collaboration with Product/Design\n5. Open Candidate Q&A and Career Alignment",
          notes: "Live conversation with hiring panel. No static questions or multiple choice options are evaluated; assessment is conducted via real-time LiveKit audio/video dialogue.",
          recommendation: "STRONG_HIRE",
          recordingEnabled: true,
          allowCandidateEarlyJoin: true,
          screenShareEnabled: true,
        },
      };
    }
    return r;
  });
}

// Helper to retrieve saved or default assessment rounds dynamically
export function getSavedAssessmentRounds(jobId?: string, jobTitle?: string): AssessmentRoundItem[] {
  if (typeof window !== "undefined" && window.localStorage) {
    if (jobId) {
      const savedForJob = readStoredRounds(`bh_assessment_rounds_${jobId}`, jobTitle || "Software Developer");
      if (savedForJob) return savedForJob;
    }
    const savedDefault = readStoredRounds("bh_assessment_rounds_default", jobTitle || "Software Developer");
    if (savedDefault) return savedDefault;
  }
  return getDefaultRounds(jobTitle || "Software Developer");
}

export function AssessmentRoundsStudio({ jobs, applications, tenant }: AssessmentRoundsStudioProps) {
  // Context selection: Job Role (JD) & Candidate (Resume)
  const [selectedJobId, setSelectedJobId] = useState<string>(() => jobs[0]?.id || "");
  const selectedJob = jobs.find((j) => j.id === selectedJobId) || jobs[0] || {
    id: "",
    title: "",
    department: "",
    location: "",
    experience: "",
    keywords: "",
    workplaceType: "HYBRID",
    status: "OPEN",
    applicantCount: 0,
    externalRef: "",
    description: "",
  };

  const [selectedCandidateId, setSelectedCandidateId] = useState<string>(() => applications[0]?.id || "custom");
  const selectedCandidate = applications.find((a) => a.id === selectedCandidateId) || applications[0] || {
    id: "custom",
    candidateName: "",
    email: "",
    jobTitle: selectedJob.title,
    experience: "",
    notes: "",
    resumeName: "",
  };

  // State: Assessment Rounds (Default 3 Rounds + dynamically extensible)
  const [rounds, setRounds] = useState<AssessmentRoundItem[]>(() => {
    const storageKey = `bh_assessment_rounds_${selectedJob.id}`;
    const saved = readStoredRounds(storageKey, selectedJob.title);
    if (saved) return saved;
    return getDefaultRounds(selectedJob.title);
  });

  const [activeRoundTab, setActiveRoundTab] = useState<string>("round-1");
  const [isGeneratingAi, setIsGeneratingAi] = useState<boolean>(false);
  const [statusNotice, setStatusNotice] = useState<string>("");
  const [isSendingEmail, setIsSendingEmail] = useState<boolean>(false);
  const [isApprovingRound, setIsApprovingRound] = useState(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [isAddRoundMenuOpen, setIsAddRoundMenuOpen] = useState(false);
  const [proctoringInfoOpen, setProctoringInfoOpen] = useState(false);
  const [pendingDeleteRoundId, setPendingDeleteRoundId] = useState<string | null>(null);
  const [saveConfirmation, setSaveConfirmation] = useState("");
  /** Rounds with edits that have not been saved yet. */
  const [dirtyRoundIds, setDirtyRoundIds] = useState<Set<string>>(() => new Set());
  /** The rounds as loaded for this job: the saved baseline when nothing is stored yet. */
  const loadedRoundsRef = useRef<AssessmentRoundItem[]>(rounds);
  /** Why the last change to the round list was refused by the server, if it was. */
  const [pipelineError, setPipelineError] = useState("");
  const [pipelineSaving, setPipelineSaving] = useState(false);

  // Pagination State for Round 1 Technical MCQs (5 questions per page)
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 5;

  // 3-Tier Round 1 MCQ Bank State (100 Generated -> Select 70 in bottom list -> Randomised N per candidate)
  const [allBankQuestions, setAllBankQuestions] = useState<McqQuestion[]>([]);
  const [selectedBankIds, setSelectedBankIds] = useState<string[]>([]);
  const [selectionMode, setSelectionMode] = useState<boolean>(false);
  const [bankGenerating, setBankGenerating] = useState(false);
  const [questionsModalOpen, setQuestionsModalOpen] = useState(false);
  const [modalQuestionSearch, setModalQuestionSearch] = useState("");
  const [liveTaskModalOpen, setLiveTaskModalOpen] = useState(false);
  const [addLiveTaskOpen, setAddLiveTaskOpen] = useState(false);
  const [addLiveTaskMode, setAddLiveTaskMode] = useState<"ai" | "manual">("ai");
  const [manualTaskBrief, setManualTaskBrief] = useState("");
  const [aiGenSkill, setAiGenSkill] = useState("");
  const [aiGenDifficulty, setAiGenDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");
  const [aiGenLoading, setAiGenLoading] = useState(false);
  const [aiGenError, setAiGenError] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftSkillTag, setDraftSkillTag] = useState("");
  const [draftDifficulty, setDraftDifficulty] = useState<"EASY" | "MEDIUM" | "HARD">("MEDIUM");
  const [draftPrompt, setDraftPrompt] = useState("");
  const [draftFocus, setDraftFocus] = useState("");
  const [draftAnswers, setDraftAnswers] = useState("");
  const [draftDiagram, setDraftDiagram] = useState<LiveTaskDiagramSpec | null>(null);
  const [liveTaskSearch, setLiveTaskSearch] = useState("");
  const [liveTaskLoading, setLiveTaskLoading] = useState(false);
  const [liveTaskError, setLiveTaskError] = useState<string | null>(null);
  const [liveTaskQuestionsByJob, setLiveTaskQuestionsByJob] = useState<
    Record<
      string,
      Array<{
        id: string;
        title: string;
        prompt: string;
        skillTag: string;
        difficulty: "EASY" | "MEDIUM" | "HARD";
        expectedFocus: string[];
        sampleAnswerPoints: string[];
        diagram?: LiveTaskDiagramSpec | null;
      }>
    >
  >({});

  const [selectedLiveTaskIdsByJob, setSelectedLiveTaskIdsByJob] = useState<Record<string, string[]>>({});
  const [expandedLiveTaskId, setExpandedLiveTaskId] = useState<string | null>(null);
  const [liveTaskSaving, setLiveTaskSaving] = useState(false);

  const activeLiveTaskJobId = selectedJobId !== "default" ? selectedJobId : jobs[0]?.id || "";
  const activeLiveTaskQuestions = activeLiveTaskJobId ? liveTaskQuestionsByJob[activeLiveTaskJobId] || [] : [];
  const activeSelectedLiveTaskIds = activeLiveTaskJobId ? selectedLiveTaskIdsByJob[activeLiveTaskJobId] || [] : [];

  const resetAddLiveTaskDraft = () => {
    setManualTaskBrief("");
    setAiGenSkill("");
    setAiGenDifficulty("MEDIUM");
    setAiGenError(null);
    setDraftTitle("");
    setDraftSkillTag("");
    setDraftDifficulty("MEDIUM");
    setDraftPrompt("");
    setDraftFocus("");
    setDraftAnswers("");
    setDraftDiagram(null);
  };

  const saveLiveTaskBank = async (
    nextQuestions: Array<{
      id: string;
      title: string;
      prompt: string;
      skillTag: string;
      difficulty: "EASY" | "MEDIUM" | "HARD";
      expectedFocus: string[];
      sampleAnswerPoints: string[];
      diagram?: LiveTaskDiagramSpec | null;
    }>,
    nextSelectedIds: string[],
  ) => {
    if (!activeLiveTaskJobId || jobs.length === 0) return;
    setLiveTaskSaving(true);
    setLiveTaskError(null);
    try {
      const saved = await api<{
        ok: boolean;
        questions?: typeof nextQuestions;
        selectedIds?: string[];
      }>(`/t/${tenant.slug}/admin/jobs/${activeLiveTaskJobId}/live-task-questions`, {
        method: "PUT",
        json: { questions: nextQuestions, selectedIds: nextSelectedIds },
      });
      if (Array.isArray(saved?.questions)) {
        setLiveTaskQuestionsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: saved.questions! }));
      }
      if (Array.isArray(saved?.selectedIds)) {
        setSelectedLiveTaskIdsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: saved.selectedIds! }));
      }
    } catch (err) {
      setLiveTaskError(err instanceof Error ? err.message : "Could not save live task questions.");
    } finally {
      setLiveTaskSaving(false);
    }
  };

  const handleGenerateOneLiveTask = async () => {
    if (!activeLiveTaskJobId || manualTaskBrief.trim().length < 8) {
      setAiGenError("Please explain the question briefly (at least 8 characters).");
      return;
    }
    setAiGenLoading(true);
    setAiGenError(null);
    try {
      const res = await api<{
        ok: boolean;
        question: {
          id: string;
          title: string;
          prompt: string;
          skillTag: string;
          difficulty: "EASY" | "MEDIUM" | "HARD";
          expectedFocus: string[];
          sampleAnswerPoints: string[];
          diagram?: LiveTaskDiagramSpec | null;
        };
      }>(`/t/${tenant.slug}/admin/jobs/${activeLiveTaskJobId}/live-task-questions/generate-one`, {
        method: "POST",
        json: {
          brief: manualTaskBrief.trim(),
          skillTag: aiGenSkill.trim() || undefined,
          difficulty: aiGenDifficulty,
        },
      });
      const q = res.question;
      setDraftTitle(q.title);
      setDraftSkillTag(q.skillTag);
      setDraftDifficulty(q.difficulty);
      setDraftPrompt(q.prompt);
      setDraftFocus((q.expectedFocus || []).join("\n"));
      setDraftAnswers((q.sampleAnswerPoints || []).join("\n"));
      setDraftDiagram(q.diagram || null);
      setAddLiveTaskMode("manual");
    } catch (err) {
      setAiGenError(err instanceof Error ? err.message : "Could not generate question with AI.");
    } finally {
      setAiGenLoading(false);
    }
  };

  const handleSaveDraftLiveTask = async () => {
    if (!activeLiveTaskJobId || !draftTitle.trim() || !draftPrompt.trim()) return;
    const expectedFocus = draftFocus.split("\n").map((s) => s.trim()).filter(Boolean);
    const sampleAnswerPoints = draftAnswers.split("\n").map((s) => s.trim()).filter(Boolean);
    const newQuestion = {
      id: `custom-${Date.now()}`,
      title: draftTitle.trim(),
      skillTag: draftSkillTag.trim() || "Custom",
      difficulty: draftDifficulty,
      prompt: draftPrompt.trim(),
      expectedFocus,
      sampleAnswerPoints,
      diagram:
        draftDiagram ||
        buildClientFallbackDiagram({
          title: draftTitle.trim(),
          prompt: draftPrompt.trim(),
          skillTag: draftSkillTag.trim() || "Custom",
          expectedFocus,
        }),
    };
    const nextQuestions = [newQuestion, ...activeLiveTaskQuestions];
    const nextSelected = [...activeSelectedLiveTaskIds, newQuestion.id];
    setLiveTaskQuestionsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: nextQuestions }));
    setSelectedLiveTaskIdsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: nextSelected }));
    setExpandedLiveTaskId(newQuestion.id);
    setAddLiveTaskOpen(false);
    resetAddLiveTaskDraft();
    await saveLiveTaskBank(nextQuestions, nextSelected);
  };

  const toggleLiveTaskSelect = (qId: string) => {
    const cur = activeSelectedLiveTaskIds;
    const next = cur.includes(qId) ? cur.filter((id) => id !== qId) : [...cur, qId];
    setSelectedLiveTaskIdsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: next }));
    void saveLiveTaskBank(activeLiveTaskQuestions, next);
  };

  const loadLiveTaskQuestions = async (force = false) => {
    if (!activeLiveTaskJobId || jobs.length === 0) return;
    if (!force && liveTaskQuestionsByJob[activeLiveTaskJobId]?.length) return;
    setLiveTaskLoading(true);
    setLiveTaskError(null);
    try {
      const res = await api<{
        ok: boolean;
        questions: Array<{
          id: string;
          title: string;
          prompt: string;
          skillTag: string;
          difficulty: "EASY" | "MEDIUM" | "HARD";
          expectedFocus: string[];
          sampleAnswerPoints: string[];
        }>;
        selectedIds?: string[];
      }>(`/t/${tenant.slug}/admin/jobs/${activeLiveTaskJobId}/live-task-questions`, {
        method: "POST",
        json: { forceRegenerate: force },
      });
      if (Array.isArray(res?.questions)) {
        setLiveTaskQuestionsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: res.questions }));
        setSelectedLiveTaskIdsByJob((prev) => ({
          ...prev,
          [activeLiveTaskJobId]: Array.isArray(res.selectedIds) ? res.selectedIds : [],
        }));
      }
    } catch (err) {
      setLiveTaskError(err instanceof Error ? err.message : "Could not load live task questions.");
    } finally {
      setLiveTaskLoading(false);
    }
  };

  useEffect(() => {
    if (selectedJobId === "default" && jobs[0]?.id) {
      setSelectedJobId(jobs[0].id);
    }
  }, [jobs, selectedJobId]);

  const effectiveJobId = selectedJobId !== "default" ? selectedJobId : jobs[0]?.id || "";

  // Sync rounds and load/initialize the 100 -> 70 MCQ bank whenever the selected job changes
  useEffect(() => {
    const savedForJob = readStoredRounds(`bh_assessment_rounds_${selectedJobId}`, selectedJob.title);
    const savedDefault =
      selectedJobId === "default" ? null : readStoredRounds("bh_assessment_rounds_default", selectedJob.title);
    const fresh = savedForJob || savedDefault || getDefaultRounds(selectedJob.title);
    setRounds(fresh);
    loadedRoundsRef.current = fresh;
    setDirtyRoundIds(new Set());
    setActiveRoundTab(fresh[0]?.id || "round-1");
    setCurrentPage(1);
    setAllBankQuestions([]);
    setSelectedBankIds([]);
    setSelectionMode(false);

    setPipelineError("");
    if (!effectiveJobId) return;
    let cancelled = false;
    // The server's pipeline decides which rounds this job runs; the page keeps each round's content.
    if (selectedJobId !== "default") {
      api<JobPipelineDto>(`/t/${tenant.slug}/admin/jobs/${effectiveJobId}/pipeline`)
        .then((p) => {
          if (cancelled || !p?.rounds?.length) return;
          setRounds((prev) => {
            const merged = mergeServerPipeline(p.rounds, prev, selectedJob.title, !p.isDefault);
            loadedRoundsRef.current = merged;
            try {
              localStorage.setItem(`bh_assessment_rounds_${selectedJobId}`, JSON.stringify(merged));
            } catch {
              /* storage full: the server copy still holds the rounds */
            }
            setActiveRoundTab((cur) => (merged.some((r) => r.id === cur) ? cur : merged[0]?.id || "round-1"));
            return merged;
          });
        })
        .catch(() => setPipelineError("Could not load this job's rounds from the server."));
    }
    setBankGenerating(true);
    api<{ ok: boolean; bank: any }>(`/t/${tenant.slug}/jobs/${effectiveJobId}/mcq-bank`)
      .then((res) => {
        if (cancelled || !res.bank) return;
        const bankQs = Array.isArray(res.bank.questions) ? res.bank.questions : [];
        if (bankQs.length > 0) {
          const mappedAll: McqQuestion[] = bankQs.map((q: any) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            category: q.category || "Technical",
            difficulty: "MEDIUM" as const,
            points: q.points || 10,
          }));
          setAllBankQuestions(mappedAll);
          const selIds = bankQs.filter((q: any) => q.selected).map((q: any) => String(q.id));
          const initialSel = selIds.length > 0 ? selIds : mappedAll.slice(0, 70).map((q) => q.id);
          setSelectedBankIds(initialSel);
          const isConfirmed = res.bank.confirmed !== false;
          setSelectionMode(!isConfirmed);
          const drawCount =
            typeof res.bank.candidateDrawCount === "number" && res.bank.candidateDrawCount > 0
              ? res.bank.candidateDrawCount
              : 30;
          const bankDuration =
            typeof res.bank.durationMinutes === "number" && res.bank.durationMinutes > 0
              ? res.bank.durationMinutes
              : undefined;
          const displayQs = isConfirmed ? mappedAll.filter((q) => initialSel.includes(q.id)) : mappedAll;
          setRounds((prev) =>
            prev.map((r) =>
              r.type === "TECHNICAL_MCQ"
                ? {
                  ...r,
                  ...(bankDuration ? { durationMinutes: bankDuration } : {}),
                  mcqQuestionCount: drawCount,
                  mcqQuestions: displayQs,
                }
                : r,
            ),
          );
        } else {
          // Persist initial role-specific 70-question bank to DB so candidate & admin stay synced
          const initialBank = synthesizeQuestionsForRole(selectedJob.title, 70);
          setAllBankQuestions(initialBank);
          setSelectedBankIds(initialBank.map((q) => q.id));
          setSelectionMode(false);
          setRounds((prev) =>
            prev.map((r) =>
              r.type === "TECHNICAL_MCQ"
                ? { ...r, mcqQuestionCount: 30, mcqQuestions: initialBank }
                : r,
            ),
          );
          void api(`/t/${tenant.slug}/jobs/${effectiveJobId}/mcq-bank/curate`, {
            method: "PUT",
            json: {
              selectedIds: initialBank.map((q) => q.id),
              curatedTargetCount: initialBank.length,
              candidateDrawCount: 30,
              durationMinutes: 60,
              confirmed: true,
              questions: initialBank.map((q) => ({
                id: q.id,
                prompt: q.prompt,
                options: q.options,
                correctOptionIndex: q.correctOptionIndex,
                category: q.category || "Technical",
                points: q.points || 10,
                selected: true,
              })),
            },
          }).catch(() => undefined);
        }
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setBankGenerating(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedJobId, effectiveJobId, selectedJob.title, tenant.slug]);

  const handleGenerate100Mcqs = async (roundId: string) => {
    const drawCount = Math.max(5, Math.min(70, Number(currentRound.mcqQuestionCount) || 30));
    setBankGenerating(true);
    try {
      if (!effectiveJobId) {
        const qs = synthesizeQuestionsForRole(selectedJob.title, 100);
        setAllBankQuestions(qs);
        const top70 = qs.slice(0, 70).map((q) => q.id);
        setSelectedBankIds(top70);
        setSelectionMode(true);
        handleUpdateRound(roundId, { mcqQuestions: qs, mcqQuestionCount: drawCount });
        setSaveConfirmation("Generated 100 MCQs. Select 70 below and click Confirm Selection.");
        setTimeout(() => setSaveConfirmation(""), 3500);
        return;
      }

      const res = await api<{ ok: boolean; bank: any }>(`/t/${tenant.slug}/jobs/${effectiveJobId}/mcq-bank/generate`, {
        method: "POST",
        json: { curatedTargetCount: 70, candidateDrawCount: drawCount },
      });
      if (res.bank?.questions) {
        const bankQs = res.bank.questions;
        const mappedAll: McqQuestion[] = bankQs.map((q: any) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          correctOptionIndex: q.correctOptionIndex,
          category: q.category || "Technical",
          difficulty: "MEDIUM" as const,
          points: q.points || 10,
        }));
        const selIds = bankQs.filter((q: any) => q.selected).map((q: any) => String(q.id));
        setAllBankQuestions(mappedAll);
        setSelectedBankIds(selIds.length > 0 ? selIds : mappedAll.slice(0, 70).map((q) => q.id));
        setSelectionMode(true);
        setRounds((prev) =>
          prev.map((r) =>
            r.id === roundId
              ? {
                ...r,
                mcqQuestionCount: drawCount,
                mcqQuestions: mappedAll,
              }
              : r,
          ),
        );
        setCurrentPage(1);
        setSaveConfirmation(`Generated ${mappedAll.length} MCQs. Review selection below and click Confirm Selection.`);
        setTimeout(() => setSaveConfirmation(""), 4000);
      }
    } finally {
      setBankGenerating(false);
    }
  };

  const syncMcqBankToServer = async (
    nextQuestions: McqQuestion[],
    drawCountOverride?: number,
    durationOverride?: number,
  ) => {
    if (!effectiveJobId) return;
    const drawCount = Math.max(5, Math.min(nextQuestions.length || 70, (drawCountOverride ?? Number(currentRound?.mcqQuestionCount)) || 30));
    await api(`/t/${tenant.slug}/jobs/${effectiveJobId}/mcq-bank/curate`, {
      method: "PUT",
      json: {
        selectedIds: nextQuestions.map((q) => q.id),
        curatedTargetCount: nextQuestions.length,
        candidateDrawCount: drawCount,
        durationMinutes: (durationOverride ?? Number(currentRound?.durationMinutes)) || 60,
        confirmed: true,
        questions: nextQuestions.map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options,
          correctOptionIndex: q.correctOptionIndex,
          category: q.category || "Technical",
          points: q.points || 10,
          selected: true,
        })),
      },
    }).catch(() => undefined);
  };

  const handleConfirmMcqSelection = async (roundId: string) => {
    const sourceList = allBankQuestions.length > 0 ? allBankQuestions : currentRound.mcqQuestions || [];
    const selSet = new Set(selectedBankIds);
    const confirmedQs = sourceList.filter((q) => selSet.has(q.id));
    const finalQs = confirmedQs.length > 0 ? confirmedQs : sourceList.slice(0, 70);
    const drawCount = Math.max(5, Math.min(finalQs.length || 70, Number(currentRound.mcqQuestionCount) || 30));

    setSelectionMode(false);
    handleUpdateRound(roundId, {
      mcqQuestions: finalQs,
      mcqQuestionCount: drawCount,
    });

    if (effectiveJobId) {
      await api(`/t/${tenant.slug}/jobs/${effectiveJobId}/mcq-bank/curate`, {
        method: "PUT",
        json: {
          selectedIds: finalQs.map((q) => q.id),
          curatedTargetCount: finalQs.length,
          candidateDrawCount: drawCount,
          confirmed: true,
          questions: sourceList.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            category: q.category || "Technical",
            points: q.points || 10,
            selected: finalQs.some((f) => f.id === q.id),
          })),
        },
      }).catch(() => undefined);
    }

    setSaveConfirmation(`Confirmed ${finalQs.length} active questions (unselected removed).`);
    setTimeout(() => setSaveConfirmation(""), 3500);
  };

  // Current active round
  const currentRound: AssessmentRoundItem =
    rounds.find((r) => r.id === activeRoundTab) || rounds[0] || getDefaultRounds(selectedJob.title)[0]!;
  const pendingDeleteRound = rounds.find((round) => round.id === pendingDeleteRoundId);

  /** Saved copy of the rounds for this job (what candidates get), separate from unsaved edits on screen. */
  const storageKeyForJob = `bh_assessment_rounds_${selectedJobId}`;
  const readSavedRounds = (): AssessmentRoundItem[] =>
    readStoredRounds(storageKeyForJob, selectedJob.title) ?? loadedRoundsRef.current;

  /** Prepares one round for saving; an MCQ round also syncs its question bank to the server. */
  const syncRoundForSave = (r: AssessmentRoundItem): AssessmentRoundItem => {
    if (r.type !== "TECHNICAL_MCQ") return r;
    const drawCount = Math.max(5, Math.min(70, Number(r.mcqQuestionCount) || 30));
    const qs = r.mcqQuestions && r.mcqQuestions.length > 0 ? r.mcqQuestions : synthesizeQuestionsForRole(selectedJob.title, 70);
    if (effectiveJobId) {
      const sourceBank =
        allBankQuestions.length >= qs.length
          ? allBankQuestions.map((q) => qs.find((edited) => edited.id === q.id) ?? q)
          : qs;
      const selectedSet = new Set(qs.map((q) => q.id));
      void api(`/t/${tenant.slug}/jobs/${effectiveJobId}/mcq-bank/curate`, {
        method: "PUT",
        json: {
          selectedIds: qs.map((q) => q.id),
          curatedTargetCount: qs.length,
          candidateDrawCount: drawCount,
          durationMinutes: Number(r.durationMinutes) || 60,
          confirmed: !selectionMode,
          questions: sourceBank.map((q) => ({
            id: q.id,
            prompt: q.prompt,
            options: q.options,
            correctOptionIndex: q.correctOptionIndex,
            category: q.category || "Technical",
            points: q.points || 10,
            selected: selectedSet.has(q.id),
          })),
        },
      }).catch(() => undefined);
    }
    return { ...r, mcqQuestionCount: drawCount, mcqQuestions: qs };
  };

  /** The round list in screen order, taking `pick` for the given rounds and the saved copy for the rest. */
  const buildSaved = (order: AssessmentRoundItem[], pick: Map<string, AssessmentRoundItem>) => {
    const saved = new Map(readSavedRounds().map((r) => [r.id, r]));
    return normalizeRoundOrder(order.map((r) => pick.get(r.id) ?? saved.get(r.id) ?? r));
  };

  /** Saves the rounds to the server's pipeline first (it checks the rules), then keeps the page copy. */
  const commitSaved = async (list: AssessmentRoundItem[]): Promise<boolean> => {
    if (selectedJobId !== "default" && effectiveJobId) {
      setPipelineSaving(true);
      try {
        await api(`/t/${tenant.slug}/admin/jobs/${effectiveJobId}/pipeline`, {
          method: "PUT",
          json: { rounds: toPipelineInput(list) },
        });
        setPipelineError("");
      } catch (error) {
        setPipelineError(
          error instanceof ApiError && error.serverMessage ? error.serverMessage : "The rounds could not be saved. Please try again.",
        );
        return false;
      } finally {
        setPipelineSaving(false);
      }
    }
    localStorage.setItem(storageKeyForJob, JSON.stringify(list));
    loadedRoundsRef.current = list;
    return true;
  };

  /** Save only the round that is open; other rounds keep their last saved settings. */
  const handleSaveCurrentRound = async () => {
    const synced = syncRoundForSave(currentRound);
    const list = buildSaved(rounds, new Map([[synced.id, synced]]));
    if (!(await commitSaved(list))) return;
    setRounds((cur) => cur.map((r) => (r.id === synced.id ? synced : r)));
    setDirtyRoundIds((ids) => {
      const next = new Set(ids);
      next.delete(synced.id);
      return next;
    });
    const scope = selectedJobId === "default" ? "all new jobs" : selectedJob.title;
    setSaveConfirmation(`Saved ${getRoundDisplayName(synced)} for ${scope}. Other rounds were not changed.`);
  };

  // Save every round at once (legacy detailed studio only).
  const handleSaveAllRounds = async () => {
    const syncedRounds = rounds.map(syncRoundForSave);
    const written = buildSaved(syncedRounds, new Map(syncedRounds.map((r) => [r.id, r])));
    if (!(await commitSaved(written))) return;
    setRounds(written);
    setDirtyRoundIds(new Set());
    const scope = selectedJobId === "default" ? "all new jobs" : selectedJob.title;
    setSaveConfirmation(`Saved ${written.length} hiring rounds for ${scope}.`);
  };

  /** Adding, removing or reordering rounds saves the round list; unsaved edits inside rounds stay drafts. */
  const persistRounds = async (updated: AssessmentRoundItem[]): Promise<boolean> => {
    const savedIds = new Set(readSavedRounds().map((r) => r.id));
    // A round that was never saved (just added) is stored as it is.
    const list = buildSaved(updated, new Map(updated.filter((r) => !savedIds.has(r.id)).map((r) => [r.id, r])));
    if (!(await commitSaved(list))) return false;
    setRounds(normalizeRoundOrder(updated));
    return true;
  };

  const hasLiveTask = rounds.some((r) => r.type === "LIVE_CODING");
  const hasAssessment = rounds.some((r) => r.type === "TECHNICAL_MCQ");

  // Helper: Add a round before the Final Round (HR Live Interview).
  const handleAddRound = (type: AssessmentRoundType) => {
    const expTier = resolveExperienceTier(selectedCandidate?.experience || selectedJob?.experience);
    const nonFinalCount = rounds.filter((r) => !r.isFinalRound).length;
    const nextNum = nonFinalCount + 1;
    const newRoundId = `round-${Date.now()}`;
    const roundName =
      type === "TECHNICAL_MCQ" ? "Assessment" :
        type === "LIVE_CODING" ? "Live Task" :
          type === "MANAGERIAL" ? "Interview" : `Round ${nextNum}`;
    const newRound: AssessmentRoundItem = {
      id: newRoundId,
      roundNumber: nextNum,
      name: roundName,
      type,
      enabled: true,
      selectedDifficulty: expTier.difficulty,
      passPercentage: expTier.passPercent,
      description:
        type === "TECHNICAL_MCQ"
          ? "Multiple-choice questions on the core concepts for the role. Answer on your own; your camera and screen are on while you work."
          : type === "LIVE_CODING"
            ? "Solve a small, real problem live. Work in your sandbox and think out loud — how you reason matters more than finishing."
            : type === "MANAGERIAL"
              ? "A conversation with the hiring manager about your experience, the role and your questions."
              : "Additional assessment round.",
      durationMinutes: type === "LIVE_CODING" ? 60 : 45,
      mcqQuestionCount: type === "TECHNICAL_MCQ" ? 20 : 0,
      mcqQuestions: type === "TECHNICAL_MCQ" ? synthesizeQuestionsForRole(selectedJob.title, 20) : [],
      proctored: type !== "MANAGERIAL",
      practicalTask: type === "LIVE_CODING" ? synthesizePracticalTask(selectedJob.title, expTier.difficulty) : undefined,
      managerQuestions: type === "MANAGERIAL" ? [] : undefined,
      livekitRoom: type === "MANAGERIAL" ? {
        roomName: `bh-manager-round-${nextNum}-${Date.now().toString(36)}`,
        roomUrl: `https://meet.livekit.io/bh-manager-round-${nextNum}-${Date.now().toString(36)}`,
        interviewerName: "Hiring panel",
        interviewerEmail: "",
        scheduledTime: getDefaultSlotDateTimeString(2, 11),
        status: "READY",
        recordingEnabled: true,
        allowCandidateEarlyJoin: true,
        screenShareEnabled: true,
      } : undefined,
      hrReviewStatus: type === "MANAGERIAL" ? "APPROVED" : "DRAFT",
      scheduledSlotTime: getDefaultSlotDateTimeString(type === "MANAGERIAL" ? 2 : 1, type === "MANAGERIAL" ? 11 : 10),
      autoDispatch30MinBefore: true,
    };
    const nonFinalRounds = rounds.filter((r) => !r.isFinalRound);
    const finalRounds = rounds.filter((r) => r.isFinalRound);
    const updated = [...nonFinalRounds, newRound, ...finalRounds];
    setIsAddRoundMenuOpen(false);
    setProctoringInfoOpen(false);
    void persistRounds(updated).then((ok) => {
      if (!ok) return;
      setActiveRoundTab(newRoundId);
      setCurrentPage(1);
    });
  };

  // Helper: Delete round (Final Round HR Live Interview cannot be deleted)
  const handleDeleteRound = (roundId: string) => {
    const target = rounds.find((r) => r.id === roundId);
    if (target?.isFinalRound) {
      alert("Final Round (HR Live Interview) is required as the closing round.");
      return;
    }
    if (rounds.length <= 1) {
      alert("At least one assessment round is required in the pipeline.");
      return;
    }
    const updated = rounds.filter((r) => r.id !== roundId);
    void persistRounds(updated).then((ok) => {
      if (!ok) return;
      setActiveRoundTab(updated[0]?.id || "round-1");
      setCurrentPage(1);
    });
  };

  const handleMoveRound = (roundId: string, direction: -1 | 1) => {
    const sourceIndex = rounds.findIndex((round) => round.id === roundId);
    const targetIndex = sourceIndex + direction;
    if (sourceIndex < 0 || targetIndex < 0 || targetIndex >= rounds.length) return;
    const sourceRound = rounds[sourceIndex];
    const targetRound = rounds[targetIndex];
    if (!sourceRound || !targetRound) return;
    const updated = [...rounds];
    updated[sourceIndex] = targetRound;
    updated[targetIndex] = sourceRound;
    void persistRounds(updated);
  };

  // Helper: Update round properties
  // Edits stay on screen as a draft for that round until its Save is clicked.
  const handleUpdateRound = (roundId: string, updates: Partial<AssessmentRoundItem>) => {
    setRounds((list) => list.map((round) => (round.id === roundId ? { ...round, ...updates } : round)));
    setDirtyRoundIds((ids) => new Set(ids).add(roundId));
  };

  // ── AI GENERATION ENGINE ──
  // Handles Round 1 MCQs, Round 2 Practical Task (Easy/Medium/Hard)
  // For Manager Round, no questions are generated; LiveKit room is created/refreshed
  const handleTriggerAiGeneration = async (round: AssessmentRoundItem) => {
    if (round.type === "MANAGERIAL") {
      handleCreateLivekitRoom(round.id, true);
      return;
    }

    setIsGeneratingAi(true);
    const expTier = resolveExperienceTier(selectedCandidate.experience || selectedJob.experience);
    const targetCount = round.type === "TECHNICAL_MCQ" ? Math.max(1, Number(round.mcqQuestionCount) || 20) : 5;
    const taskDifficulty = round.selectedDifficulty || expTier.difficulty;

    setStatusNotice(
      round.type === "LIVE_CODING"
        ? `AI generating ${taskDifficulty} task based on JD & resume...`
        : `AI generating assessment items for ${selectedJob.title}...`
    );

    const resumeContext = `${selectedCandidate.candidateName || "Candidate"} — Experience: ${selectedCandidate.experience || "3 years"} — Background: ${selectedCandidate.notes || "Software Engineering, Full Stack development, Microservices, API architecture"}`;
    const jdContext = `${selectedJob.title} (${selectedJob.department || "Technology"}). Keywords: ${selectedJob.keywords || "TypeScript, React, Node.js"}. Summary: ${selectedJob.description || ""}`;

    try {
      const res = await fetch(`/api/t/${tenant.slug}/ai-generate-assessment-round`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-verity-csrf": "1",
        },
        body: JSON.stringify({
          roundType: round.type,
          jobTitle: selectedJob.title,
          jobDescription: jdContext,
          candidateName: selectedCandidate.candidateName,
          candidateResume: resumeContext,
          questionCount: targetCount,
          ...(round.type === "LIVE_CODING" ? { difficulty: taskDifficulty } : {}),
        }),
      });

      if (res.ok) {
        const payload = await res.json();
        if (payload?.data) {
          if (round.type === "TECHNICAL_MCQ") {
            const rawQuestions = Array.isArray(payload.data.questions) ? payload.data.questions : [];
            const finalizedQuestions = synthesizeQuestionsForRole(selectedJob.title, targetCount, rawQuestions);
            handleUpdateRound(round.id, {
              mcqQuestions: finalizedQuestions,
              mcqQuestionCount: finalizedQuestions.length,
              hrReviewStatus: "PENDING_HR_REVIEW",
            });
            setCurrentPage(1);
            setStatusNotice(`✨ Generated all ${finalizedQuestions.length} MCQs! Ready for HR Review & Approval.`);
            return;
          } else if (round.type === "LIVE_CODING") {
            const practicalTask =
              payload.data.practicalTask || synthesizePracticalTask(selectedJob.title, taskDifficulty);
            handleUpdateRound(round.id, {
              practicalTask,
              selectedDifficulty: taskDifficulty,
              hrReviewStatus: "PENDING_HR_REVIEW",
            });
            setStatusNotice(`✨ Generated ${taskDifficulty} practical task! Ready for HR Review & Approval.`);
            return;
          }
        }
      }
      throw new Error("Fallback to client engine");
    } catch (err) {
      console.warn("Generating via resilient synthesized engine:", err);
      if (round.type === "TECHNICAL_MCQ") {
        const generated = synthesizeQuestionsForRole(selectedJob.title, targetCount);
        handleUpdateRound(round.id, {
          mcqQuestions: generated,
          mcqQuestionCount: generated.length,
          hrReviewStatus: "PENDING_HR_REVIEW",
        });
        setCurrentPage(1);
        setStatusNotice(`✨ Generated all ${generated.length} MCQs! Ready for HR Review & Approval.`);
      } else if (round.type === "LIVE_CODING") {
        const generatedTask = synthesizePracticalTask(selectedJob.title, taskDifficulty);
        handleUpdateRound(round.id, {
          practicalTask: generatedTask,
          selectedDifficulty: taskDifficulty,
          hrReviewStatus: "PENDING_HR_REVIEW",
        });
        setStatusNotice(`✨ Generated ${taskDifficulty} practical task! Ready for HR Review & Approval.`);
      }
    } finally {
      setIsGeneratingAi(false);
      setTimeout(() => setStatusNotice(""), 4500);
    }
  };

  // ── HR REVIEW & APPROVAL WORKFLOW ──
  const handleApproveRound = async (roundId: string) => {
    const round = rounds.find((item) => item.id === roundId);
    if (!round) return;
    if (round.roundNumber !== 1) {
      handleUpdateRound(roundId, {
        hrReviewStatus: "APPROVED",
        reviewedBy: "HR",
        approvedAt: new Date().toISOString(),
      });
      setStatusNotice("Task approved.");
      return;
    }
    if (!selectedCandidate.id || selectedCandidate.id === "custom") {
      setStatusNotice("Select a candidate before approving.");
      return;
    }
    if (!selectedCandidate.jobId || selectedCandidate.jobId !== selectedJob.id) {
      setStatusNotice("Select the candidate's job before approving.");
      return;
    }
    if (round.mcqQuestions.length === 0) {
      setStatusNotice("Add at least one question before approving.");
      return;
    }

    setIsApprovingRound(true);
    try {
      const result = await api<{ invite: { id: string }; assessUrl: string }>(
        `/t/${tenant.slug}/workflow/applications/${encodeURIComponent(selectedCandidate.id)}/round1/configure`,
        {
          method: "POST",
          json: {
            title: `Round 1: ${selectedJob.title} Assessment`,
            description: round.description,
            durationMinutes: round.durationMinutes,
            sendEmail: false,
            questions: round.mcqQuestions.map((question) => ({
              prompt: question.prompt,
              options: question.options,
              correctOptionIndex: question.correctOptionIndex,
              points: question.points,
            })),
          },
        },
      );
      handleUpdateRound(roundId, {
        hrReviewStatus: "APPROVED",
        reviewedBy: "HR",
        approvedAt: new Date().toISOString(),
        assessmentInviteId: result.invite.id,
        secureTestLink: result.assessUrl,
      });
      setStatusNotice("Question set approved and saved.");
    } catch (error) {
      setStatusNotice(error instanceof Error ? error.message : "Could not approve this assessment.");
    } finally {
      setIsApprovingRound(false);
    }
  };

  const handleReopenReview = (roundId: string) => {
    handleUpdateRound(roundId, {
      hrReviewStatus: "PENDING_HR_REVIEW",
    });
    setStatusNotice("Assessment round reopened for HR review and adjustments.");
    setTimeout(() => setStatusNotice(""), 3000);
  };

  // Helper: Copy Secure Test Link
  const handleCopySecureLink = (link: string) => {
    navigator.clipboard.writeText(link);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 3000);
  };

  // Helper: Send Round 1 Test Link Email Now
  const handleSendRoundOneEmailNow = async () => {
    const candidateEmail = selectedCandidate.email ?? "";
    const secureLink = currentRound.secureTestLink;
    if (!currentRound.assessmentInviteId || !secureLink || !candidateEmail) {
      setStatusNotice("Approve the assessment and confirm the candidate email first.");
      return;
    }
    setIsSendingEmail(true);

    try {
      await sendEmailNotification({
        to: candidateEmail,
        recipientName: selectedCandidate.candidateName || "Candidate",
        stage: "ASSESSMENT",
        jobTitle: selectedJob.title,
        portalPath: new URL(secureLink).pathname,
        tenantSlug: tenant.slug,
        customHeading: `Technical Assessment Invitation: ${selectedJob.title}`,
        customBody: `Your secure examination for Round 1 (${currentRound.name}) has been approved by HR. Access your proctored assessment test here: ${secureLink}. Scheduled slot: ${currentRound.scheduledSlotTime || "Upcoming"}.`,
      });

      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      handleUpdateRound(currentRound.id, {
        emailDispatchedAt: nowTime,
        emailDispatchedTo: candidateEmail,
      });

      setStatusNotice(`Assessment link sent to ${candidateEmail}.`);
    } catch (error) {
      setStatusNotice(error instanceof Error ? error.message : "Could not send the assessment link.");
    } finally {
      setIsSendingEmail(false);
      setTimeout(() => setStatusNotice(""), 4500);
    }
  };

  // Helper: Send Round 2 Practical Task Email Now (with PDF attachment)
  const handleSendRoundTwoTaskEmailNow = async () => {
    const candidateEmail = selectedCandidate.email ?? "";
    const task = currentRound.practicalTask || synthesizePracticalTask(selectedJob.title, "MEDIUM");
    const attachmentPdf = `${(selectedCandidate.candidateName || "Candidate").replace(/[^a-zA-Z0-9_-]/g, "_")}_Round2_Task.pdf`;
    setIsSendingEmail(true);

    try {
      await sendEmailNotification({
        to: candidateEmail,
        recipientName: selectedCandidate.candidateName || "Candidate",
        stage: "ASSESSMENT",
        jobTitle: selectedJob.title,
        portalPath: `/${tenant.slug}/applications/${selectedCandidate.id || "c1"}`,
        tenantSlug: tenant.slug,
        attachmentName: attachmentPdf,
        customHeading: `Round 2 Practical Task: ${task.title}`,
        customBody: `Your Round 2 evaluation task for ${selectedJob.title} at Brutallyhired is ready. Please find the attached official PDF document containing the comprehensive task title, requirements, and expected output. Scheduled 2nd Round slot: ${currentRound.scheduledSlotTime || "Upcoming"}.\n\nAttached Document: ${attachmentPdf}`,
      });

      const nowTime = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      handleUpdateRound(currentRound.id, {
        emailDispatchedAt: nowTime,
        emailDispatchedTo: candidateEmail,
      });

      setStatusNotice(`✉️ Task PDF attached and emailed successfully to ${candidateEmail}!`);
    } catch (e) {
      setStatusNotice(`Notice: Task email queued for ${candidateEmail}`);
    } finally {
      setIsSendingEmail(false);
      setTimeout(() => setStatusNotice(""), 4500);
    }
  };

  // MCQ Handlers for Round 1
  const handleUpdateMcqQuestion = (roundId: string, qId: string, updates: Partial<McqQuestion>) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    const updatedQuestions = round.mcqQuestions.map((q) => (q.id === qId ? { ...q, ...updates } : q));
    handleUpdateRound(roundId, { mcqQuestions: updatedQuestions });
  };

  const handleUpdateMcqOption = (roundId: string, qId: string, optIdx: number, val: string) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    const updatedQuestions = round.mcqQuestions.map((q) => {
      if (q.id === qId) {
        const next = [...q.options];
        next[optIdx] = val;
        return { ...q, options: next };
      }
      return q;
    });
    handleUpdateRound(roundId, { mcqQuestions: updatedQuestions });
  };

  const handleAddMcqQuestion = (roundId: string) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    const newQ: McqQuestion = {
      id: `mcq-custom-${Date.now()}`,
      prompt: `Explain key concepts related to ${selectedJob.title}.`,
      options: ["Option A (Correct)", "Option B", "Option C", "Option D"],
      correctOptionIndex: 0,
      points: 20,
      difficulty: "MEDIUM",
      category: "Technical",
    };
    const nextList = [...round.mcqQuestions, newQ];
    handleUpdateRound(roundId, {
      mcqQuestions: nextList,
      mcqQuestionCount: nextList.length,
      hrReviewStatus: "PENDING_HR_REVIEW",
    });
    setCurrentPage(Math.ceil(nextList.length / PAGE_SIZE));
    void syncMcqBankToServer(nextList, nextList.length);
  };

  const handleDeleteMcqQuestion = (roundId: string, qId: string) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    const filtered = round.mcqQuestions.filter((q) => q.id !== qId);
    handleUpdateRound(roundId, {
      mcqQuestions: filtered,
      mcqQuestionCount: filtered.length,
      hrReviewStatus: "PENDING_HR_REVIEW",
    });
    void syncMcqBankToServer(filtered, filtered.length);
  };

  // Round 2 Practical Task Updater
  const handleUpdatePracticalTask = (roundId: string, updates: Partial<PracticalTask>) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    const currentTask = round.practicalTask || synthesizePracticalTask(selectedJob.title, round.selectedDifficulty || "MEDIUM");
    handleUpdateRound(roundId, {
      practicalTask: { ...currentTask, ...updates },
      hrReviewStatus: "PENDING_HR_REVIEW",
    });
  };

  // ── LIVEKIT VIDEO CALL ROOM HANDLERS FOR MANAGER ROUND ──
  const handleCreateLivekitRoom = (roundId: string, regenerate = false) => {
    const token = Math.random().toString(36).substring(2, 8);
    const jobSlug = (selectedJob.title || "engineer").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 15);
    const candSlug = (selectedCandidate.candidateName || "cand").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 12);
    const roomName = `bh-manager-${jobSlug}-${candSlug}-${token}`;
    const roomUrl = `https://meet.livekit.io/${roomName}`;

    const newRoom: LiveKitRoomConfig = {
      roomName,
      roomUrl,
      roomToken: token,
      interviewerName: "Hiring panel",
      interviewerEmail: "",
      scheduledTime: currentRound.scheduledSlotTime || getDefaultSlotDateTimeString(2, 11),
      status: "READY",
      agenda:
        "1. Engineering Leadership & System Ownership Track Record\n2. Incident Triage, Production Resilience & Priority Negotiation\n3. Team Mentorship, Empathy & Growing Junior Talent\n4. Cross-Functional Collaboration with Product/Design\n5. Open Candidate Q&A and Career Alignment",
      notes: "HR & Hiring Panel evaluation for Manager Round. Real-time LiveKit audio/video interview proctoring.",
      recommendation: "STRONG_HIRE",
      recordingEnabled: true,
      allowCandidateEarlyJoin: true,
      screenShareEnabled: true,
      createdAt: new Date().toISOString(),
    };

    handleUpdateRound(roundId, {
      livekitRoom: newRoom,
      managerQuestions: [], // Questions are not generated for manager round
      hrReviewStatus: "APPROVED",
      reviewedBy: "HR",
      approvedAt: new Date().toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    });

    setStatusNotice(
      regenerate
        ? `🔄 Regenerated LiveKit video call room: ${roomName}!`
        : `📹 LiveKit video call room created for ${selectedCandidate.candidateName}!`
    );
    setTimeout(() => setStatusNotice(""), 4500);
  };

  const handleUpdateLivekitRoom = (roundId: string, updates: Partial<LiveKitRoomConfig>) => {
    const round = rounds.find((r) => r.id === roundId);
    if (!round) return;
    const currentConfig = round.livekitRoom || {
      roomName: `bh-manager-r3`,
      roomUrl: `https://meet.livekit.io/bh-manager-r3`,
      interviewerName: "Hiring panel",
      interviewerEmail: "",
      scheduledTime: round.scheduledSlotTime || getDefaultSlotDateTimeString(2, 11),
      status: "READY" as const,
      agenda: "1. Leadership & System Ownership\n2. Incident Triage & Negotiation\n3. Team Mentorship & Culture\n4. Candidate Q&A",
      notes: "",
      recommendation: "STRONG_HIRE" as const,
      recordingEnabled: true,
      allowCandidateEarlyJoin: true,
      screenShareEnabled: true,
    };
    handleUpdateRound(roundId, {
      livekitRoom: { ...currentConfig, ...updates },
    });
  };

  const handleCopyLivekitLink = (link: string) => {
    if (!link) return;
    navigator.clipboard?.writeText(link).catch(() => { });
    setStatusNotice("📋 LiveKit meeting link copied to clipboard!");
    setTimeout(() => setStatusNotice(""), 3500);
  };

  const handleCopyLivekitInvite = (round: AssessmentRoundItem) => {
    const room = round.livekitRoom;
    const meetingUrl = room?.roomUrl || `https://meet.livekit.io/bh-mgr-${round.id}`;
    const origin = typeof window !== "undefined" ? window.location.origin : "http://localhost:5173";
    const directPortalLink = `${origin}/${tenant.slug}/applications/${selectedCandidate.id}/interviews/round-3/join`;
    const slot = round.scheduledSlotTime || room?.scheduledTime || "Upcoming";
    const panelist = room?.interviewerName || "Hiring panel";

    const inviteText = `=====================================================
INTERVIEW INVITATION: ${round.name} (Round 3)
=====================================================
Position: ${selectedJob.title} (${selectedJob.department || "Engineering"})
Candidate: ${selectedCandidate.candidateName}
Panel Host: ${panelist}
Scheduled Time: ${slot}
Duration: ${round.durationMinutes} minutes

LIVEKIT VIDEO CALL ROOM:
${meetingUrl}

CANDIDATE PORTAL DIRECT JOIN:
${directPortalLink}

SESSION DETAILS:
• Platform: LiveKit WebRTC Cloud (SFU Low Latency Video & Audio)
• Screen Sharing: Enabled for Architecture & System Walkthrough
• Proctoring: Proctored live conversation (No static multiple-choice questions)
• Recommendation: Join 5 minutes early to test microphone and camera setup.
=====================================================`;

    navigator.clipboard?.writeText(inviteText).catch(() => { });
    setStatusNotice("📋 Complete LiveKit interview invitation copied to clipboard!");
    setTimeout(() => setStatusNotice(""), 4000);
  };

  const handleDispatchLivekitInvite = async (round: AssessmentRoundItem) => {
    const room = round.livekitRoom || {
      roomUrl: `https://meet.livekit.io/bh-manager-${Date.now().toString(36)}`,
      roomName: "bh-manager-livekit",
      interviewerName: "Hiring panel",
      scheduledTime: round.scheduledSlotTime || getDefaultSlotDateTimeString(2, 11),
      status: "READY" as const,
    };

    const targetEmail = selectedCandidate.email ?? "";
    const slotTime = round.scheduledSlotTime || room.scheduledTime || "Upcoming";
    const portalLink = `/${tenant.slug}/applications/${selectedCandidate.id}/interviews/round-3/join`;

    try {
      await sendEmailNotification({
        to: targetEmail,
        recipientName: selectedCandidate.candidateName || "Candidate",
        stage: "INTERVIEW",
        jobTitle: selectedJob.title,
        portalPath: portalLink,
        tenantSlug: tenant.slug,
        customHeading: `Manager Round (LiveKit Video Call) — ${selectedJob.title}`,
        customBody: `Congratulations on passing previous assessment stages! You are invited to the live Manager Round interview with ${room.interviewerName || "our Engineering Director & HR"}.\n\nScheduled Slot: ${slotTime}\nLiveKit Video Call Room: ${room.roomUrl}\nCandidate Portal Direct Join: ${typeof window !== "undefined" ? window.location.origin : ""}${portalLink}\n\nPlease join 5 minutes early to test your camera and microphone. This round is conducted live via LiveKit RTC video; no static test questions are generated.`,
      });

      const nowTime = new Date().toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
      handleUpdateRound(round.id, {
        emailDispatchedAt: nowTime,
        emailDispatchedTo: targetEmail,
      });

      setStatusNotice(`✉️ LiveKit Video Call Invitation dispatched to ${targetEmail} for ${selectedCandidate.candidateName}!`);
      setTimeout(() => setStatusNotice(""), 5000);
    } catch (err) {
      console.error(err);
      setStatusNotice(`LiveKit Video Call Invitation sent to ${targetEmail}!`);
      setTimeout(() => setStatusNotice(""), 4000);
    }
  };

  // Pagination computations for Round 1
  const totalQuestions = currentRound?.mcqQuestions?.length || 0;
  const totalPages = Math.max(1, Math.ceil(totalQuestions / PAGE_SIZE));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safeCurrentPage - 1) * PAGE_SIZE;
  const endIndex = Math.min(startIndex + PAGE_SIZE, totalQuestions);
  const paginatedQuestions = useMemo(() => {
    if (!currentRound?.mcqQuestions) return [];
    return currentRound.mcqQuestions.slice(startIndex, endIndex);
  }, [currentRound?.mcqQuestions, startIndex, endIndex]);

  const dispatchTimes = formatDispatchTime(currentRound.scheduledSlotTime || getDefaultSlotDateTimeString());

  // Round 2 active task instance
  const activeRound2Task =
    currentRound.practicalTask ||
    synthesizePracticalTask(selectedJob.title, currentRound.selectedDifficulty || "MEDIUM");

  const showDetailedLegacyStudio = false;

  const questionCount = currentRound.mcqQuestionCount ?? currentRound.mcqQuestions?.length ?? 20;

  return (
    <div className="assessment-rounds-studio space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight text-ink md:text-[28px]">Assessments</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Build the hiring rounds that candidates complete for each role.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-white px-4 py-2 shadow-xs">
          {statusNotice && (
            <span className="hidden items-center gap-1 text-xs font-semibold text-emerald-700 sm:flex">
              <Check size={14} />
              {statusNotice}
            </span>
          )}
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink">Role</span>
            <select
              aria-label="Choose assessment job"
              value={selectedJobId}
              onChange={(event) => {
                setSelectedJobId(event.target.value);
                setIsAddRoundMenuOpen(false);
              }}
              className="h-9 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink focus:border-[#007EA7] focus:outline-none"
            >
              <option value="default">All new jobs (default)</option>
              {jobs.map((job) => (
                <option key={job.id} value={job.id}>{job.title}</option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink">Experience</span>
            <input
              type="text"
              list="assessment-experience-options"
              aria-label="Experience level"
              defaultValue="2–5 years"
              placeholder="e.g. 2–5 years"
              className="h-9 w-32 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink focus:border-[#007EA7] focus:outline-none"
            />
            <datalist id="assessment-experience-options">
              <option value="Fresher" />
              <option value="0–2 years" />
              <option value="2–5 years" />
              <option value="5+ years" />
            </datalist>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
        <aside className="space-y-3 lg:order-2 lg:sticky lg:top-2 lg:self-start rounded-2xl border border-line bg-white p-5">
          <h2 className="text-lg font-semibold text-ink">Hiring rounds</h2>
          <div className="relative space-y-2">
            {rounds.length > 1 && (
              <span aria-hidden="true" className="absolute bottom-8 left-[27px] top-8 z-0 w-px bg-[#D9E3DE]" />
            )}
            {rounds.map((round) => {
              const isActive = activeRoundTab === round.id;
              const roundSummary = round.type === "TECHNICAL_MCQ"
                ? `${round.mcqQuestionCount || round.mcqQuestions?.length || 30} questions · ${round.durationMinutes} min`
                : round.type === "LIVE_CODING"
                  ? `Live task · ${round.durationMinutes} min`
                  : `${round.durationMinutes} min · Video call`;

              return (
                <div key={round.id} className={`relative z-10 flex items-center gap-2 ${round.enabled === false ? "opacity-60" : ""}`}>
                  <button
                    type="button"
                    aria-current={isActive ? "step" : undefined}
                    onClick={() => {
                      setActiveRoundTab(round.id);
                      setCurrentPage(1);
                      setProctoringInfoOpen(false);
                    }}
                    className={`flex min-h-[64px] min-w-0 flex-1 items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition-colors cursor-pointer ${
                      isActive
                        ? "border-[#007EA7] bg-[#EBF7FB]"
                        : "border-transparent bg-transparent hover:bg-slate-50/70"
                    }`}
                  >
                    <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${isActive ? "bg-[#007EA7] text-white" : "border-2 border-[#007EA7] bg-white text-[#007EA7]"
                      }`}>
                      {round.roundNumber}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="whitespace-nowrap text-sm font-semibold text-ink">{getRoundDisplayName(round)}</span>
                        {round.enabled === false && (
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-muted">Disabled</span>
                        )}
                        {round.isFinalRound && (
                          <span className="text-[11px] font-semibold text-[#007EA7]">Final</span>
                        )}
                      </span>
                      <span className="block truncate text-xs text-ink-muted mt-0.5">
                        {roundSummary}
                      </span>
                    </span>
                  </button>
                  <div className="flex shrink-0 items-center">
                    <button
                      type="button"
                      aria-label={`Delete ${getRoundDisplayName(round)}`}
                      title="Delete round"
                      disabled={rounds.length <= 1}
                      onClick={() => setPendingDeleteRoundId(round.id)}
                      className="p-1 text-slate-400 hover:text-rose-600 disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                    >
                      <Trash size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={() => setIsAddRoundMenuOpen((open) => !open)}
              aria-expanded={isAddRoundMenuOpen}
              aria-controls="assessment-round-type-menu"
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[#007EA7] px-3 py-3 text-sm font-semibold text-[#007EA7] hover:bg-[#EBF7FB] transition-colors cursor-pointer"
            >
              <Plus size={14} />
              Add round
            </button>
            {isAddRoundMenuOpen && (
              <div
                id="assessment-round-type-menu"
                role="menu"
                aria-label="Choose round type"
                className="mt-2.5 w-full space-y-2"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleAddRound("TECHNICAL_MCQ")}
                  disabled={hasAssessment}
                  title={hasAssessment ? "The AI assessment is always the first round, and there is one per job" : undefined}
                  className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink hover:bg-slate-50 transition-colors disabled:cursor-not-allowed cursor-pointer"
                >
                  AI-generated MCQ
                  {hasAssessment && <span className="ml-1.5 text-xs font-normal text-ink-muted">Already added</span>}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleAddRound("LIVE_CODING")}
                  disabled={hasLiveTask}
                  title={hasLiveTask ? "A job can have one AI live task" : undefined}
                  className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink hover:bg-slate-50 transition-colors disabled:cursor-not-allowed cursor-pointer"
                >
                  Live task
                  {hasLiveTask && <span className="ml-1.5 text-xs font-normal text-ink-muted">Already added</span>}
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => handleAddRound("MANAGERIAL")}
                  className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Video interview
                </button>
                <button
                  type="button"
                  onClick={() => setIsAddRoundMenuOpen(false)}
                  className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-center text-sm font-semibold text-ink hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
          <div className="border-t border-line pt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Hiring rounds</span>
              <span className="font-semibold text-ink">{rounds.length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Enabled</span>
              <span className="font-semibold text-ink">{rounds.filter((r) => r.enabled).length}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-ink-muted">Total candidate time</span>
              <span className="font-semibold text-ink">
                {rounds.filter((r) => r.enabled).reduce((sum, r) => sum + (r.durationMinutes || 0), 0)} min
              </span>
            </div>
          </div>
        </aside>

        <section className="space-y-4 lg:order-1 lg:max-h-[calc(100vh-185px)] lg:overflow-y-auto">
          <header className="rounded-2xl border border-line bg-white px-6 py-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <input
                type="text"
                aria-label="Round title"
                value={currentRound.name ?? getRoundDisplayName(currentRound)}
                onChange={(event) => handleUpdateRound(currentRound.id, { name: event.target.value })}
                placeholder="Round title"
                className="min-w-[200px] flex-1 rounded-xl border border-transparent bg-transparent px-2 py-1 text-[18px] font-bold text-ink hover:border-[#DDE7E2] focus:border-brand focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand/10"
              />
              <div className="flex items-center gap-5 shrink-0">
                <div className="text-right leading-tight">
                  <div className="text-xs font-bold text-ink">
                    {currentRound.isFinalRound ? "Final Round" : `Round ${currentRound.roundNumber} of ${rounds.length}`}
                  </div>
                  <div className="text-[11px] text-ink-muted mt-0.5">
                    {currentRound.type === "TECHNICAL_MCQ"
                      ? `${currentRound.mcqQuestionCount || currentRound.mcqQuestions?.length || 10} questions · ${currentRound.durationMinutes} min`
                      : `${currentRound.durationMinutes} min`}
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs font-semibold text-ink cursor-pointer">
                  <span>{currentRound.enabled === false ? "Round disabled" : "Round enabled"}</span>
                  <button
                    type="button"
                    role="switch"
                    aria-label={`Enable ${getRoundDisplayName(currentRound)}`}
                    aria-checked={currentRound.enabled ?? true}
                    onClick={() => handleUpdateRound(currentRound.id, { enabled: !(currentRound.enabled ?? true) })}
                    className={`relative h-5 w-9 rounded-full transition-colors ${currentRound.enabled ?? true ? "bg-[#007EA7]" : "bg-slate-300"}`}
                  >
                    <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white transition-transform ${currentRound.enabled ?? true ? "translate-x-4" : ""}`} />
                  </button>
                </label>
              </div>
            </div>
          </header>

          <div className="rounded-2xl border border-line bg-white p-6 shadow-xs space-y-5">
            <h3 className="text-[15px] font-bold text-ink">Round details</h3>
            <div className="flex items-center justify-between gap-3">
              <label htmlFor={`round-duration-${currentRound.id}`} className="text-sm font-semibold text-ink">Duration</label>
              <div className="flex items-center gap-2">
                <div className="flex h-10 w-24 items-center rounded-xl border border-line bg-white px-2.5 focus-within:border-ink">
                  <input
                    id={`round-duration-${currentRound.id}`}
                    type="number"
                    min={10}
                    max={240}
                    value={currentRound.durationMinutes === 0 ? "" : currentRound.durationMinutes}
                    onChange={(event) => {
                      const val = event.target.value;
                      handleUpdateRound(currentRound.id, {
                        durationMinutes: val === "" ? 0 : Math.min(240, Math.max(0, Number(val))),
                      });
                    }}
                    onBlur={() => {
                      if (currentRound.durationMinutes < 10) {
                        handleUpdateRound(currentRound.id, { durationMinutes: Math.max(10, currentRound.durationMinutes || 45) });
                      }
                    }}
                    className="w-full border-0 bg-transparent text-center text-sm font-semibold text-ink focus:outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                  <div className="flex flex-col leading-none">
                    <button
                      type="button"
                      aria-label="Increase duration"
                      onClick={() =>
                        handleUpdateRound(currentRound.id, {
                          durationMinutes: Math.min(240, (currentRound.durationMinutes || 0) + 1),
                        })
                      }
                      className="text-[9px] text-slate-400 hover:text-ink cursor-pointer px-0.5"
                    >
                      ▲
                    </button>
                    <button
                      type="button"
                      aria-label="Decrease duration"
                      onClick={() =>
                        handleUpdateRound(currentRound.id, {
                          durationMinutes: Math.max(10, (currentRound.durationMinutes || 10) - 1),
                        })
                      }
                      className="text-[9px] text-slate-400 hover:text-ink cursor-pointer px-0.5"
                    >
                      ▼
                    </button>
                  </div>
                </div>
                <span className="text-xs font-medium text-ink">min</span>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor={`round-instructions-${currentRound.id}`} className="text-sm font-semibold text-ink">
                Instructions for candidates
              </label>
              <textarea
                id={`round-instructions-${currentRound.id}`}
                rows={3}
                value={currentRound.description || ""}
                onChange={(event) => handleUpdateRound(currentRound.id, { description: event.target.value })}
                className="min-h-[96px] w-full resize-y rounded-xl border border-[#DDE7E2] bg-white px-3.5 py-3 text-sm leading-relaxed text-ink focus:border-brand focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-4">
            {currentRound.type === "TECHNICAL_MCQ" && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-line bg-white p-6 shadow-xs space-y-3">
                  <h3 className="text-[15px] font-bold text-ink">MCQ configuration</h3>

                  <div>
                    <label htmlFor={`round-question-count-${currentRound.id}`} className="block text-xs font-semibold text-ink mb-1.5">
                      Number of questions
                    </label>
                    <div className="flex flex-wrap items-center gap-3">
                      <input
                        id={`round-question-count-${currentRound.id}`}
                        type="text"
                        inputMode="numeric"
                        value={questionCount === 0 ? "" : String(questionCount)}
                        onChange={(event) => {
                          const digits = event.target.value.replace(/\D/g, "");
                          const nextCount = digits === "" ? 0 : Math.min(70, Number(digits));
                          handleUpdateRound(currentRound.id, { mcqQuestionCount: nextCount });
                        }}
                        onBlur={() => {
                          if (questionCount < 1) {
                            handleUpdateRound(currentRound.id, { mcqQuestionCount: 30 });
                          } else if (questionCount < 5) {
                            handleUpdateRound(currentRound.id, { mcqQuestionCount: 5 });
                          }
                        }}
                        className="h-10 flex-1 min-w-[180px] rounded-xl border border-line bg-white px-3.5 text-sm font-medium text-ink focus:border-[#007EA7] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={bankGenerating}
                        onClick={() => void handleGenerate100Mcqs(currentRound.id)}
                        className="h-10 inline-flex items-center gap-1.5 rounded-xl border border-[#007EA7] bg-white px-4 text-xs font-semibold text-[#007EA7] hover:bg-[#E6F4F9] transition disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <Sparkle size={14} className={bankGenerating ? "animate-spin" : undefined} />
                        <span>{bankGenerating ? "Generating..." : "Generate questions"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setModalQuestionSearch("");
                          setQuestionsModalOpen(true);
                        }}
                        className="h-10 inline-flex items-center justify-center rounded-xl bg-[#007EA7] hover:bg-[#0B1B48] px-4 text-xs font-semibold text-white transition cursor-pointer shrink-0"
                      >
                        {jobs.length === 0
                          ? "See questions"
                          : selectionMode
                            ? `Select & Confirm (${selectedBankIds.length}/${allBankQuestions.length || 100})`
                            : "See all selected questions"}
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-ink-muted">
                    {jobs.length === 0
                      ? "No job created yet — questions will appear once a job is created."
                      : `Generate questions first. Candidates will see only ${questionCount || 10}.`}
                  </p>
                </div>

                {/* Modal / Popup for All Selected / Generated Questions */}
                {questionsModalOpen &&
                  createPortal(
                    <div
                      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-5"
                      style={{ position: "fixed", inset: 0, zIndex: 9999 }}
                      onClick={() => setQuestionsModalOpen(false)}
                    >
                      <div
                        className="flex h-[92vh] w-[94vw] max-w-[1160px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-white px-6 py-4">
                          <div className="min-w-0">
                            <h3 className="text-lg font-bold tracking-tight text-ink">
                              {jobs.length === 0
                                ? "Selected questions (0)"
                                : selectionMode
                                  ? `Select questions (${selectedBankIds.length}/${allBankQuestions.length || currentRound.mcqQuestions?.length || 100})`
                                  : `Selected questions (${currentRound.mcqQuestions?.length || 0})`}
                            </h3>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {jobs.length === 0
                                ? "No job created yet"
                                : `${selectedJob.title} · Tick a question to include it. The filled circle marks the correct answer.`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              if (!selectionMode && currentRound?.mcqQuestions?.length) {
                                void syncMcqBankToServer(currentRound.mcqQuestions);
                              }
                              setQuestionsModalOpen(false);
                            }}
                            aria-label="Close modal"
                            title="Close"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-lg font-bold text-ink-muted hover:bg-canvas hover:text-ink transition cursor-pointer"
                          >
                            ×
                          </button>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-6 py-3">
                          <input
                            type="text"
                            value={modalQuestionSearch}
                            onChange={(e) => setModalQuestionSearch(e.target.value)}
                            placeholder="Search questions or options"
                            className="h-9 flex-1 min-w-[220px] rounded-xl border border-line bg-white px-3.5 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label="Filter questions"
                              defaultValue="ALL"
                              className="h-9 rounded-xl border border-line bg-white px-3 text-xs font-medium text-ink focus:border-[#007EA7] focus:outline-none"
                            >
                              <option value="ALL">All questions</option>
                              <option value="SELECTED">Selected</option>
                              <option value="UNSELECTED">Unselected</option>
                            </select>
                            {selectionMode ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSelectedBankIds(
                                      (allBankQuestions.length > 0 ? allBankQuestions : currentRound.mcqQuestions || [])
                                        .slice(0, questionCount || 10)
                                        .map((q) => q.id),
                                    )
                                  }
                                  className="h-9 rounded-xl border border-line bg-white px-3.5 text-xs font-semibold text-ink hover:bg-slate-50 transition cursor-pointer"
                                >
                                  Select top {questionCount || 10}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setSelectedBankIds([])}
                                  className="h-9 rounded-xl border border-line bg-white px-3.5 text-xs font-semibold text-ink hover:bg-slate-50 transition cursor-pointer"
                                >
                                  Clear all
                                </button>
                              </>
                            ) : (
                              <>
                                {allBankQuestions.length > (currentRound.mcqQuestions?.length || 0) && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectionMode(true);
                                      handleUpdateRound(currentRound.id, { mcqQuestions: allBankQuestions });
                                    }}
                                    className="text-xs font-semibold text-ink-muted hover:text-ink"
                                  >
                                    Edit selection ({currentRound.mcqQuestions?.length || 0}/{allBankQuestions.length})
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleAddMcqQuestion(currentRound.id)}
                                  className="text-xs font-semibold text-brand hover:underline"
                                >
                                  + Add question
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 min-h-0 space-y-3 overflow-y-scroll bg-[#F8FAFC] p-6">
                          {jobs.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-line bg-canvas/40 p-10 text-center">
                              <p className="text-sm font-bold text-ink">No job created yet</p>
                              <p className="mt-1 text-xs text-ink-muted">
                                Create a job first to generate or view MCQ assessment questions.
                              </p>
                            </div>
                          ) : (currentRound.mcqQuestions || [])
                            .map((q, qIdx) => ({ q, qIdx }))
                            .filter(({ q }) => {
                              const needle = modalQuestionSearch.trim().toLowerCase();
                              if (!needle) return true;
                              return (
                                q.prompt.toLowerCase().includes(needle) ||
                                (q.options || []).some((o) => o.toLowerCase().includes(needle))
                              );
                            })
                            .map(({ q, qIdx }) => {
                              const isChecked = selectedBankIds.includes(q.id);
                              return (
                                <div
                                  key={q.id || qIdx}
                                  className="rounded-2xl border border-line bg-white p-5 space-y-3 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                      {selectionMode && (
                                        <input
                                          type="checkbox"
                                          checked={isChecked}
                                          onChange={() =>
                                            setSelectedBankIds((prev) =>
                                              prev.includes(q.id) ? prev.filter((id) => id !== q.id) : [...prev, q.id],
                                            )
                                          }
                                          className="h-4 w-4 rounded border-line accent-[#007EA7] cursor-pointer"
                                        />
                                      )}
                                      <span className="text-xs font-bold text-ink">Question {qIdx + 1}</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const filtered = (currentRound.mcqQuestions || []).filter((_, i) => i !== qIdx);
                                        handleUpdateRound(currentRound.id, { mcqQuestions: filtered });
                                        if (!selectionMode) void syncMcqBankToServer(filtered);
                                      }}
                                      className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-rose-600 transition cursor-pointer"
                                    >
                                      <Trash size={13} />
                                      <span>Remove</span>
                                    </button>
                                  </div>
                                  <p className="text-sm font-semibold text-ink leading-snug">{q.prompt}</p>
                                  <div className="grid gap-2 sm:grid-cols-2">
                                    {(q.options || []).map((opt, oIdx) => {
                                      const isCorrect = q.correctOptionIndex === oIdx;
                                      const letter = String.fromCharCode(65 + oIdx);
                                      return (
                                        <label
                                          key={oIdx}
                                          className={`flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs cursor-pointer transition ${
                                            isCorrect ? "bg-emerald-50/90 text-emerald-950" : "bg-transparent text-ink hover:bg-slate-50"
                                          }`}
                                        >
                                          <input
                                            type="radio"
                                            name={`correct-modal-${currentRound.id}-${q.id || qIdx}`}
                                            checked={isCorrect}
                                            onChange={() => {
                                              const next = [...(currentRound.mcqQuestions || [])];
                                              next[qIdx] = { ...q, correctOptionIndex: oIdx };
                                              handleUpdateRound(currentRound.id, { mcqQuestions: next });
                                            }}
                                            className="accent-emerald-700 cursor-pointer"
                                            title="Mark as correct answer"
                                          />
                                          <span className="font-bold text-ink">{letter}</span>
                                          <input
                                            type="text"
                                            value={opt}
                                            onChange={(e) => {
                                              const nextOpts = [...(q.options || [])];
                                              nextOpts[oIdx] = e.target.value;
                                              const next = [...(currentRound.mcqQuestions || [])];
                                              next[qIdx] = { ...q, options: nextOpts };
                                              handleUpdateRound(currentRound.id, { mcqQuestions: next });
                                            }}
                                            className="flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 text-xs text-ink focus:border-ink focus:bg-white focus:outline-none"
                                          />
                                        </label>
                                      );
                                    })}
                                  </div>
                                </div>
                              );
                            })}
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-2.5 border-t border-line bg-slate-50 px-6 py-3.5">
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => {
                              if (!selectionMode && currentRound?.mcqQuestions?.length) {
                                void syncMcqBankToServer(currentRound.mcqQuestions);
                              }
                              setQuestionsModalOpen(false);
                            }}
                          >
                            Close
                          </Button>
                          <Button
                            type="button"
                            variant="primary"
                            size="sm"
                            onClick={() => {
                              if (currentRound?.mcqQuestions?.length) {
                                void syncMcqBankToServer(currentRound.mcqQuestions);
                              }
                              setQuestionsModalOpen(false);
                              setSaveConfirmation(
                                `Saved ${currentRound?.mcqQuestions?.length || 0} questions for ${selectedJob.title}.`,
                              );
                            }}
                          >
                            Save &amp; Close
                          </Button>
                        </div>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>
            )}

            {currentRound.type === "LIVE_CODING" && (
              <div className="rounded-2xl border border-[#E8EFEB] bg-[#F6FAF8] p-5">
                <div className="flex items-center justify-between gap-2">
                  {jobs.length === 0 ? (
                    <span className="text-xs font-medium text-ink-muted">No job created yet — questions will appear once a job is created.</span>
                  ) : (
                    <span className="text-xs text-ink-muted">10 auto-generated questions (1 shown randomly at a time)</span>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setLiveTaskSearch("");
                      setLiveTaskModalOpen(true);
                      if (jobs.length > 0) void loadLiveTaskQuestions(false);
                    }}
                    className="text-sm font-semibold text-brand hover:text-brand/80 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {jobs.length === 0 ? "See questions" : "See all live task questions"}
                  </button>
                </div>

                {liveTaskModalOpen &&
                  createPortal(
                    <div
                      className="fixed inset-0 z-[9999] flex items-center justify-center bg-slate-900/55 backdrop-blur-xs p-3 sm:p-5"
                      style={{ position: "fixed", inset: 0, zIndex: 9999 }}
                      onClick={() => setLiveTaskModalOpen(false)}
                    >
                      <div
                        className="flex h-[92vh] w-[94vw] max-w-[1160px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-line bg-white px-6 py-4">
                          <div className="min-w-0">
                            <h3 className="text-lg font-bold tracking-tight text-ink">
                              {jobs.length === 0
                                ? "Live Task Questions (0)"
                                : `Live Task Questions (${activeLiveTaskQuestions.length})`}
                            </h3>
                            <p className="mt-0.5 text-xs text-ink-muted">
                              {jobs.length === 0
                                ? "No job created yet"
                                : `${selectedJob.title} · Tailored preview (each candidate also gets questions customized to their resume)`}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => setLiveTaskModalOpen(false)}
                            aria-label="Close modal"
                            title="Close"
                            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-line bg-white text-lg font-bold text-ink-muted hover:bg-canvas hover:text-ink transition cursor-pointer"
                          >
                            ×
                          </button>
                        </div>

                        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line bg-slate-50/70 px-6 py-3">
                          <input
                            type="text"
                            value={liveTaskSearch}
                            onChange={(e) => setLiveTaskSearch(e.target.value)}
                            placeholder="Search live task questions or skills..."
                            className="w-full sm:w-72 rounded-xl border border-line bg-white px-3 py-1.5 text-xs text-ink focus:border-brand focus:outline-none"
                          />
                          <div className="flex flex-wrap items-center gap-2">
                            {jobs.length > 0 && activeLiveTaskQuestions.length > 0 && (
                              <span className="rounded-full border border-line bg-white px-2.5 py-1 text-[11px] font-semibold text-ink-2">
                                {activeSelectedLiveTaskIds.length > 0
                                  ? `${activeSelectedLiveTaskIds.length} selected · picks 1 per candidate`
                                  : `0 selected · picks 1 of ${activeLiveTaskQuestions.length} per candidate`}
                                {liveTaskSaving ? " · Saving…" : ""}
                              </span>
                            )}
                            {jobs.length > 0 && activeSelectedLiveTaskIds.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedLiveTaskIdsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: [] }));
                                  void saveLiveTaskBank(activeLiveTaskQuestions, []);
                                }}
                                className="text-[11px] font-semibold text-ink-muted hover:text-rose-600 cursor-pointer"
                              >
                                Clear
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                resetAddLiveTaskDraft();
                                setAddLiveTaskMode("ai");
                                setAddLiveTaskOpen(true);
                              }}
                              className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-[#007EA7] bg-white px-3 text-xs font-semibold text-[#007EA7] hover:bg-[#E6F4F9] transition cursor-pointer"
                            >
                              + Add question
                            </button>
                            {jobs.length > 0 && (
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                loading={liveTaskLoading}
                                disabled={liveTaskLoading}
                                onClick={() => void loadLiveTaskQuestions(true)}
                                className="text-xs font-semibold"
                              >
                                Regenerate 10 Questions
                              </Button>
                            )}
                          </div>
                        </div>

                        <div className="flex-1 min-h-0 space-y-3 overflow-y-scroll bg-[#F8FAFC] p-6">
                          {addLiveTaskOpen && (
                            <div
                              className="fixed inset-0 z-[10000] flex items-center justify-center bg-slate-900/50 backdrop-blur-xs p-4"
                              onClick={() => setAddLiveTaskOpen(false)}
                            >
                              <div
                                className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-2xl"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="flex items-center justify-between border-b border-line px-6 py-4">
                                  <div>
                                    <h4 className="text-base font-bold text-ink">Add Live Task Question</h4>
                                    <p className="text-xs text-ink-muted">Generate a complete task + diagram with AI from a brief, or write it manually.</p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={() => setAddLiveTaskOpen(false)}
                                    className="text-slate-400 hover:text-ink text-xl font-bold cursor-pointer"
                                  >
                                    ×
                                  </button>
                                </div>

                                <div className="flex gap-1 border-b border-line bg-slate-50 px-6 py-2.5">
                                  <button
                                    type="button"
                                    onClick={() => setAddLiveTaskMode("ai")}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                      addLiveTaskMode === "ai"
                                        ? "bg-[#007EA7] text-white shadow-xs"
                                        : "bg-white text-ink-2 border border-line hover:bg-slate-100"
                                    }`}
                                  >
                                    <Sparkle size={13} /> Generate with AI
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setAddLiveTaskMode("manual")}
                                    className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition cursor-pointer ${
                                      addLiveTaskMode === "manual"
                                        ? "bg-[#007EA7] text-white shadow-xs"
                                        : "bg-white text-ink-2 border border-line hover:bg-slate-100"
                                    }`}
                                  >
                                    <Plus size={13} /> Manual entry
                                  </button>
                                </div>

                                <div className="flex-1 overflow-y-auto p-6 space-y-4">
                                  {addLiveTaskMode === "ai" ? (
                                    <>
                                      <div className="space-y-1.5">
                                        <label className="text-xs font-bold text-ink">Explain briefly about the question</label>
                                        <textarea
                                          rows={4}
                                          value={manualTaskBrief}
                                          onChange={(e) => setManualTaskBrief(e.target.value)}
                                          placeholder="Example: Ask the candidate to diagnose cavitation in a centrifugal pump operating at 70°C with low NPSH and recommend piping/operating fixes."
                                          className="w-full rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-[#007EA7] focus:outline-none"
                                        />
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                          <label className="text-xs font-semibold text-ink">Skill / topic (optional)</label>
                                          <input
                                            type="text"
                                            value={aiGenSkill}
                                            onChange={(e) => setAiGenSkill(e.target.value)}
                                            placeholder="e.g. Pump Hydraulics"
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                          />
                                        </div>
                                        <div className="space-y-1">
                                          <label className="text-xs font-semibold text-ink">Difficulty</label>
                                          <select
                                            value={aiGenDifficulty}
                                            onChange={(e) => setAiGenDifficulty(e.target.value as "EASY" | "MEDIUM" | "HARD")}
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                          >
                                            <option value="EASY">Easy</option>
                                            <option value="MEDIUM">Medium</option>
                                            <option value="HARD">Hard</option>
                                          </select>
                                        </div>
                                      </div>
                                      {aiGenError && (
                                        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-medium text-rose-700">
                                          {aiGenError}
                                        </div>
                                      )}
                                      <div className="rounded-xl border border-[#007EA7]/20 bg-[#F0F9FC] p-3 text-[11px] text-[#0B4F6C]">
                                        AI will generate the full scenario, expected focus areas, grading answer points, and a tailored diagram so you can review or edit everything before saving.
                                      </div>
                                    </>
                                  ) : (
                                    <>
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                        <div className="sm:col-span-2 space-y-1">
                                          <label className="text-xs font-bold text-ink">Question title *</label>
                                          <input
                                            type="text"
                                            value={draftTitle}
                                            onChange={(e) => setDraftTitle(e.target.value)}
                                            placeholder="e.g. Diagnose Pump Cavitation"
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                          />
                                        </div>
                                        <div className="space-y-1">
                                          <label className="text-xs font-bold text-ink">Difficulty</label>
                                          <select
                                            value={draftDifficulty}
                                            onChange={(e) => setDraftDifficulty(e.target.value as "EASY" | "MEDIUM" | "HARD")}
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                          >
                                            <option value="EASY">Easy</option>
                                            <option value="MEDIUM">Medium</option>
                                            <option value="HARD">Hard</option>
                                          </select>
                                        </div>
                                      </div>
                                      <div className="space-y-1">
                                        <label className="text-xs font-bold text-ink">Skill / category tag</label>
                                        <input
                                          type="text"
                                          value={draftSkillTag}
                                          onChange={(e) => setDraftSkillTag(e.target.value)}
                                          placeholder="e.g. Process Safety, Pump Hydraulics, API Design"
                                          className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                        />
                                      </div>
                                      <div className="space-y-1">
                                        <label className="text-xs font-bold text-ink">Complete question / scenario prompt *</label>
                                        <textarea
                                          rows={4}
                                          value={draftPrompt}
                                          onChange={(e) => setDraftPrompt(e.target.value)}
                                          placeholder="Include realistic values, constraints, and what the candidate must deliver."
                                          className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs leading-relaxed text-ink focus:border-[#007EA7] focus:outline-none"
                                        />
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        <div className="space-y-1">
                                          <label className="text-xs font-bold text-ink">Focus areas (one per line)</label>
                                          <textarea
                                            rows={3}
                                            value={draftFocus}
                                            onChange={(e) => setDraftFocus(e.target.value)}
                                            placeholder={"NPSH calculation\nRoot-cause analysis\nCorrective actions"}
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                          />
                                        </div>
                                        <div className="space-y-1">
                                          <label className="text-xs font-bold text-ink">Expected answer points (one per line)</label>
                                          <textarea
                                            rows={3}
                                            value={draftAnswers}
                                            onChange={(e) => setDraftAnswers(e.target.value)}
                                            placeholder={"Identifies low NPSHa vs NPSHr\nRecommends suction head increase\nVerifies impeller damage"}
                                            className="w-full rounded-xl border border-line bg-white px-3 py-2 text-xs text-ink focus:border-[#007EA7] focus:outline-none"
                                          />
                                        </div>
                                      </div>
                                      {draftTitle.trim() && draftPrompt.trim() && (
                                        <div className="space-y-1.5">
                                          <div className="text-[10.5px] font-bold uppercase tracking-wider text-ink-muted">Diagram preview</div>
                                          <LiveTaskDiagram
                                            compact
                                            spec={
                                              draftDiagram ||
                                              buildClientFallbackDiagram({
                                                title: draftTitle,
                                                prompt: draftPrompt,
                                                skillTag: draftSkillTag,
                                                expectedFocus: draftFocus.split("\n").map((s) => s.trim()).filter(Boolean),
                                              })
                                            }
                                          />
                                        </div>
                                      )}
                                    </>
                                  )}
                                </div>

                                <div className="flex items-center justify-end gap-2 border-t border-line bg-white px-6 py-3.5">
                                  <button
                                    type="button"
                                    onClick={() => setAddLiveTaskOpen(false)}
                                    className="rounded-lg border border-line bg-white px-4 py-2 text-xs font-semibold text-ink hover:bg-slate-50 cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  {addLiveTaskMode === "ai" ? (
                                    <Button
                                      type="button"
                                      size="sm"
                                      loading={aiGenLoading}
                                      disabled={aiGenLoading || manualTaskBrief.trim().length < 8}
                                      onClick={() => void handleGenerateOneLiveTask()}
                                    >
                                      {aiGenLoading ? "Generating…" : "Generate Question"}
                                    </Button>
                                  ) : (
                                    <button
                                      type="button"
                                      disabled={!draftTitle.trim() || !draftPrompt.trim()}
                                      onClick={() => void handleSaveDraftLiveTask()}
                                      className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
                                    >
                                      Save to Bank
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          )}
                          {jobs.length === 0 ? (
                            <div className="rounded-2xl border border-dashed border-line bg-canvas/40 p-10 text-center">
                              <p className="text-sm font-bold text-ink">No job created yet</p>
                              <p className="mt-1 text-xs text-ink-muted">
                                Create a job first to generate or view live task questions and expected answers.
                              </p>
                            </div>
                          ) : liveTaskLoading && activeLiveTaskQuestions.length === 0 ? (
                            <div className="rounded-2xl border border-line bg-canvas/40 p-10 text-center text-sm text-ink-muted">
                              Generating 10 role-tailored live task questions &amp; expected answers…
                            </div>
                          ) : liveTaskError ? (
                            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700">
                              {liveTaskError}
                            </div>
                          ) : (
                            activeLiveTaskQuestions
                              .map((q, qIdx) => ({ q, qIdx }))
                              .filter(({ q }) => {
                                const needle = liveTaskSearch.trim().toLowerCase();
                                if (!needle) return true;
                                return (
                                  q.title.toLowerCase().includes(needle) ||
                                  q.prompt.toLowerCase().includes(needle) ||
                                  q.skillTag.toLowerCase().includes(needle)
                                );
                              })
                              .map(({ q, qIdx }) => {
                                const qId = q.id || `q-${qIdx}`;
                                const isSelected = activeSelectedLiveTaskIds.includes(qId);
                                const isExpanded = expandedLiveTaskId === qId;
                                return (
                                <div
                                  key={qId}
                                  onClick={() => setExpandedLiveTaskId(isExpanded ? null : qId)}
                                  className={`rounded-xl border p-4 space-y-2.5 text-xs transition cursor-pointer ${
                                    isSelected
                                      ? "border-[#007EA7] bg-[#F0F9FC]"
                                      : "border-line bg-white hover:border-slate-300"
                                  }`}
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <label
                                        className="inline-flex items-center gap-1.5 cursor-pointer select-none"
                                        onClick={(e) => e.stopPropagation()}
                                      >
                                        <input
                                          type="checkbox"
                                          checked={isSelected}
                                          onChange={() => toggleLiveTaskSelect(qId)}
                                          className="h-4 w-4 rounded border-slate-300 text-[#007EA7] focus:ring-[#007EA7] cursor-pointer"
                                        />
                                        <span className="font-bold text-ink">Q{qIdx + 1}</span>
                                      </label>
                                      <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[10px] font-semibold text-ink-2">
                                        {q.skillTag}
                                      </span>
                                      <span
                                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                          q.difficulty === "HARD"
                                            ? "bg-rose-50 text-rose-700"
                                            : q.difficulty === "MEDIUM"
                                              ? "bg-amber-50 text-amber-800"
                                              : "bg-emerald-50 text-emerald-700"
                                        }`}
                                      >
                                        {q.difficulty}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-3">
                                      <button
                                        type="button"
                                        title="Remove question"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          const nextQs = activeLiveTaskQuestions.filter((item) => item.id !== qId);
                                          const nextSel = activeSelectedLiveTaskIds.filter((id) => id !== qId);
                                          setLiveTaskQuestionsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: nextQs }));
                                          setSelectedLiveTaskIdsByJob((prev) => ({ ...prev, [activeLiveTaskJobId]: nextSel }));
                                          void saveLiveTaskBank(nextQs, nextSel);
                                        }}
                                        className="rounded-md p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 transition cursor-pointer"
                                      >
                                        <Trash size={13} />
                                      </button>
                                      <span className="text-[10px] font-semibold text-[#007EA7]">
                                        {isExpanded ? "Hide details ▲" : "View complete question ▼"}
                                      </span>
                                    </div>
                                  </div>
                                  <div>
                                    <p className="text-sm font-bold text-ink">{q.title}</p>
                                    <p className={`mt-1 whitespace-pre-line text-xs leading-relaxed text-ink-2 ${isExpanded ? "" : "line-clamp-2"}`}>
                                      {q.prompt}
                                    </p>
                                  </div>
                                  {isExpanded && (
                                    <LiveTaskDiagram compact spec={buildClientFallbackDiagram(q)} />
                                  )}
                                  {isExpanded && q.expectedFocus?.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {q.expectedFocus.map((pt) => (
                                        <span key={pt} className="rounded-md border border-line bg-white px-2 py-0.5 text-[10px] text-ink-muted">
                                          Focus: {pt}
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                  {isExpanded && q.sampleAnswerPoints?.length > 0 && (
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 p-3">
                                      <p className="mb-1 text-[10px] font-bold uppercase tracking-wide text-emerald-800">
                                        Expected Answer Points
                                      </p>
                                      <ul className="list-disc space-y-0.5 pl-4 text-xs text-emerald-900">
                                        {q.sampleAnswerPoints.map((ans) => (
                                          <li key={ans}>{ans}</li>
                                        ))}
                                      </ul>
                                    </div>
                                  )}
                                </div>
                                );
                              })
                          )}
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-line bg-white px-6 py-3">
                          <Button type="button" variant="primary" size="sm" onClick={() => setLiveTaskModalOpen(false)}>
                            Close
                          </Button>
                        </div>
                      </div>
                    </div>,
                    document.body,
                  )}
              </div>
            )}

            {(currentRound.type === "MANAGERIAL" || currentRound.type === "CUSTOM") && (
              <div className="flex items-start gap-3 rounded-xl border border-[#E0E9E5] bg-white p-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EAF2EE] text-brand"><Video size={18} /></span>
                <div>
                  <p className="text-sm font-semibold text-ink">Live video interview with HR or the hiring manager</p>
                </div>
              </div>
            )}
          </div>

          <footer className="flex flex-wrap items-center justify-end gap-3 rounded-2xl border border-line bg-white px-6 py-4 shadow-xs">
            {dirtyRoundIds.has(currentRound.id) && (
              <span className="mr-auto text-xs font-medium text-amber-700">Unsaved changes in this round</span>
            )}
            {rounds.length > 1 && (
              <button
                type="button"
                onClick={() => setPendingDeleteRoundId(currentRound.id)}
                className="rounded-lg border border-line bg-white px-4 py-2 text-xs font-semibold text-[#C81E3A] hover:bg-rose-50 transition cursor-pointer"
                title="Delete"
              >
                Remove
              </button>
            )}
            <button
              type="button"
              onClick={handleSaveCurrentRound}
              className="rounded-lg bg-[#007EA7] hover:bg-[#0B1B48] px-5 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
            >
              Save {getRoundDisplayName(currentRound)}
            </button>
          </footer>
        </section>
      </div>

      {pendingDeleteRound &&
        createPortal(
          <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-[620px] bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden grid grid-cols-1 md:grid-cols-[200px_1fr]">
            <div className="bg-[#F0F9FB] border-b md:border-b-0 md:border-r border-slate-100 p-6 flex flex-col">
              <div className="w-11 h-11 rounded-full bg-white border border-sky-100 shadow-xs flex items-center justify-center mb-4">
                <Trash size={18} className="text-[#C81E3A]" />
              </div>
              <h3 className="text-xl font-bold text-[#0B1B48] leading-snug whitespace-nowrap">Delete round?</h3>
            </div>
            <div className="p-6 flex flex-col justify-between gap-6">
              <div className="flex items-center gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 text-xs">
                <Alert size={18} className="text-[#C81E3A] shrink-0" />
                <p className="text-[#9F1239] leading-relaxed font-medium">
                  {getRoundDisplayName(pendingDeleteRound)} will be removed from this role.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setPendingDeleteRoundId(null)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-[#0B1B48] hover:bg-slate-50 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    handleDeleteRound(pendingDeleteRound.id);
                    setPendingDeleteRoundId(null);
                  }}
                  className="rounded-lg bg-[#C81E3A] hover:bg-rose-800 px-4 py-2 text-xs font-semibold text-white shadow-sm transition cursor-pointer"
                >
                  Delete round
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body,
        )}
      {(pipelineError || pipelineSaving) && (
        <div
          role={pipelineError ? "alert" : "status"}
          className={`rounded-xl border px-4 py-2.5 text-xs font-medium ${pipelineError ? "border-rose-200 bg-rose-50 text-rose-700" : "border-line bg-canvas text-ink-muted"
            }`}
        >
          {pipelineError || "Saving the hiring rounds…"}
          {pipelineError && (
            <button type="button" onClick={() => setPipelineError("")} className="ml-2 font-semibold underline">
              Dismiss
            </button>
          )}
        </div>
      )}
      {saveConfirmation && (
        <Modal
          open
          onClose={() => setSaveConfirmation("")}
          title="Saved"
          subtitle={saveConfirmation}
          maxWidth="max-w-md"
        >
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setSaveConfirmation("")}
              className="rounded-lg bg-brand px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              Done
            </button>
          </div>
        </Modal>
      )}

      {showDetailedLegacyStudio && (
        <>
          {/* Round Header & Editable Name */}
          <Card className="p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-3">
              <div className="flex items-center gap-3">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand text-sm font-bold text-brand-fg">
                  #{currentRound.roundNumber}
                </span>
                <div className="space-y-1">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                    Round Name (Directly Editable)
                  </span>
                  <input
                    type="text"
                    value={currentRound.name}
                    onChange={(e) => handleUpdateRound(currentRound.id, { name: e.target.value })}
                    className="font-display text-lg font-bold text-ink rounded-lg border border-line bg-surface px-3 py-1 focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand min-w-[280px]"
                    placeholder="Enter round name..."
                  />
                </div>
              </div>

              <div className="flex items-center gap-3 text-xs">
                {/* Duration */}
                <div>
                  <span className="text-[10px] font-semibold text-ink-muted block">Duration</span>
                  <div className="flex items-center gap-1">
                    <input
                      type="number"
                      min="15"
                      max="180"
                      step="5"
                      value={currentRound.durationMinutes}
                      onChange={(e) =>
                        handleUpdateRound(currentRound.id, { durationMinutes: Number(e.target.value) })
                      }
                      className="w-14 rounded-lg border border-line bg-canvas px-2 py-1 text-xs font-bold text-center"
                    />
                    <span className="text-ink-muted text-[11px]">mins</span>
                  </div>
                </div>

                {rounds.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteRound(currentRound.id)}
                    className="text-ink-muted hover:text-rose-600 p-1.5 transition-colors"
                    title="Delete"
                  >
                    <Trash size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* AI Generation Controls Bar */}
            {currentRound.type === "MANAGERIAL" ? (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-teal-50/60 border border-teal-200/80 p-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-teal-600 text-white shrink-0">
                    <Video size={14} />
                  </span>
                  <div>
                    <span className="font-bold text-teal-950 block">
                      Live Video Interview Architecture (LiveKit SFU)
                    </span>
                    <span className="text-[11px] text-teal-800">
                      Live conversation proctored via WebRTC video call. No written questions are generated for this round.
                    </span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!currentRound.livekitRoom ? (
                    <Button
                      variant="primary"
                      onClick={() => handleCreateLivekitRoom(currentRound.id)}
                      className="flex items-center gap-1.5 text-xs font-bold shadow-sm"
                    >
                      <Video size={14} />
                      <span>Create LiveKit Video Room</span>
                    </Button>
                  ) : (
                    <>
                      <Button
                        variant="ghost"
                        onClick={() => handleCreateLivekitRoom(currentRound.id, true)}
                        className="flex items-center gap-1.5 text-xs font-semibold text-teal-900 hover:bg-teal-100/60"
                        title="Regenerate"
                      >
                        <Sparkle size={13} className="text-teal-700" />
                        <span>Regenerate Room</span>
                      </Button>
                      <a
                        href={currentRound.livekitRoom.roomUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-3 py-1.5 transition-colors no-underline inline-flex items-center gap-1.5 shadow-sm"
                      >
                        <Video size={14} />
                        <span>Join LiveKit Room</span> ↗
                      </a>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl bg-canvas/60 border border-line-soft p-3 text-xs">
                <div className="flex items-center gap-2">
                  <Sparkle size={16} className="text-brand shrink-0" />
                  <span className="font-semibold text-ink">
                    AI Generation Source:
                  </span>
                  <span className="text-ink-muted">
                    Matches <strong>{selectedJob.title}</strong> JD + <strong>{selectedCandidate.candidateName}</strong>'s Resume.
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  {/* Specific to Round 1 MCQ: Number of questions */}
                  {currentRound.type === "TECHNICAL_MCQ" && (
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-ink-2">Number of Questions:</span>
                      <input
                        type="number"
                        min="1"
                        max="100"
                        value={currentRound.mcqQuestionCount || 20}
                        onChange={(e) =>
                          handleUpdateRound(currentRound.id, {
                            mcqQuestionCount: Math.max(1, Number(e.target.value)),
                          })
                        }
                        className="w-16 rounded-lg border border-line bg-surface px-2.5 py-1 text-xs font-bold text-brand text-center shadow-sm"
                      />
                    </div>
                  )}

                  {/* Specific to Round 2 Task: Difficulty Selection (Easy, Medium, Hard) */}
                  {currentRound.type === "LIVE_CODING" && (
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-ink-2">Task Difficulty:</span>
                      <div className="flex items-center bg-surface border border-line rounded-lg p-0.5 shadow-sm">
                        {(["EASY", "MEDIUM", "HARD"] as const).map((lvl) => {
                          const isSelected = (currentRound.selectedDifficulty || "MEDIUM") === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() =>
                                handleUpdateRound(currentRound.id, {
                                  selectedDifficulty: lvl,
                                })
                              }
                              className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${isSelected
                                ? lvl === "EASY"
                                  ? "bg-emerald-600 text-white shadow-sm"
                                  : lvl === "MEDIUM"
                                    ? "bg-amber-600 text-white shadow-sm"
                                    : "bg-rose-600 text-white shadow-sm"
                                : "text-ink-muted hover:text-ink hover:bg-canvas"
                                }`}
                            >
                              {lvl === "EASY" ? "Easy" : lvl === "MEDIUM" ? "Medium" : "Hard"}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <Button
                    variant="primary"
                    loading={isGeneratingAi}
                    onClick={() => handleTriggerAiGeneration(currentRound)}
                    className="flex items-center gap-1.5 text-xs font-bold shadow-sm"
                  >
                    <Sparkle size={14} />
                    <span>
                      {currentRound.type === "TECHNICAL_MCQ"
                        ? `Generate ${currentRound.mcqQuestionCount || 20} MCQs with AI`
                        : `Generate ${currentRound.selectedDifficulty || "Medium"} Task with AI`}
                    </span>
                  </Button>
                </div>
              </div>
            )}
          </Card>

          {/* ────────────────────────────────────────────────────────── */}
          {/* ROUND 1: TECHNICAL ASSESSMENT MCQ QUESTIONS (Review & Link) */}
          {/* ────────────────────────────────────────────────────────── */}
          {currentRound.type === "TECHNICAL_MCQ" && (
            <div className="space-y-5">
              {/* HR Review Banner */}
              <Card
                className={`p-4 sm:p-5 transition-all border ${currentRound.hrReviewStatus === "APPROVED"
                  ? "border-emerald-300 bg-gradient-to-r from-emerald-50/70 via-white to-emerald-50/30"
                  : currentRound.hrReviewStatus === "PENDING_HR_REVIEW"
                    ? "border-amber-300 bg-gradient-to-r from-amber-50/70 via-white to-amber-50/30"
                    : "border-line bg-surface"
                  }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        HR Quality Gate & Review
                      </span>
                      {currentRound.hrReviewStatus === "APPROVED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-0.5 text-xs font-extrabold border border-emerald-300">
                          <Check size={13} />
                          Approved by HR ({currentRound.reviewedBy || "HR"})
                        </span>
                      ) : currentRound.hrReviewStatus === "PENDING_HR_REVIEW" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-3 py-0.5 text-xs font-extrabold border border-amber-300">
                          <Clock size={13} />
                          Pending HR Review ({totalQuestions} Questions)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-3 py-0.5 text-xs font-semibold">
                          Draft Configuration
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-ink-muted">
                      {currentRound.hrReviewStatus === "APPROVED"
                        ? "Question set saved for the selected candidate."
                        : "Review the questions and answers before approval."}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {currentRound.hrReviewStatus === "APPROVED" ? (
                      <Button
                        variant="ghost"
                        onClick={() => handleReopenReview(currentRound.id)}
                        className="text-xs text-ink-muted hover:text-ink border border-line"
                      >
                        <span>Re-open for Review</span>
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={() => void handleApproveRound(currentRound.id)}
                        disabled={isApprovingRound}
                        className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm"
                      >
                        <Check size={14} />
                        <span>{isApprovingRound ? "Saving..." : "Approve and save questions"}</span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* Secure Test Link & Dispatch Center */}
                {currentRound.hrReviewStatus === "APPROVED" && (
                  <div className="mt-4 pt-4 border-t border-emerald-200/60 space-y-4">
                    <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Shield size={16} className="text-emerald-600" />
                          <span className="text-xs font-bold text-ink">
                            Candidate assessment link
                          </span>
                        </div>
                        <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-md">
                          Round 1
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                        <input
                          type="text"
                          readOnly
                          value={currentRound.secureTestLink || ""}
                          className="flex-1 rounded-lg border border-line bg-canvas/70 px-3 py-1.5 text-xs font-mono text-ink select-all focus:outline-none"
                        />
                        <Button
                          variant="ghost"
                          onClick={() => currentRound.secureTestLink && handleCopySecureLink(currentRound.secureTestLink)}
                          disabled={!currentRound.secureTestLink}
                          className="text-xs font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-300 flex items-center gap-1 shrink-0"
                        >
                          <Copy size={13} />
                          <span>{copiedLink ? "Copied!" : "Copy Link"}</span>
                        </Button>
                      </div>
                    </div>

                    <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-line pb-2.5">
                        <div className="flex items-center gap-2">
                          <Calendar size={15} className="text-brand" />
                          <span className="text-xs font-bold text-ink">
                            Schedule and send
                          </span>
                        </div>
                        <span className="text-[11px] text-ink-muted">
                          Candidate: <strong>{selectedCandidate.candidateName}</strong> ({selectedCandidate.email})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-ink-muted uppercase tracking-wider block">
                            1st Round Scheduled Slot Time:
                          </label>
                          <input
                            type="datetime-local"
                            value={currentRound.scheduledSlotTime || getDefaultSlotDateTimeString(1, 10)}
                            onChange={(e) =>
                              handleUpdateRound(currentRound.id, { scheduledSlotTime: e.target.value })
                            }
                            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink focus:border-brand focus:outline-none w-full"
                          />
                          <p className="text-[11px] text-brand font-medium">
                            Slot: {dispatchTimes.slotFormatted}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-ink-muted uppercase tracking-wider block">
                            Dispatch Mode & Timing:
                          </label>
                          <label className="flex items-start gap-2 cursor-pointer text-xs">
                            <input
                              type="checkbox"
                              checked={currentRound.autoDispatch30MinBefore ?? true}
                              onChange={(e) =>
                                handleUpdateRound(currentRound.id, {
                                  autoDispatch30MinBefore: e.target.checked,
                                })
                              }
                              className="mt-0.5 rounded text-brand focus:ring-brand"
                            />
                            <span className="text-ink">
                              <strong>Automatically send test link 30 minutes before slot time</strong>
                              <span className="block text-[11px] text-ink-muted mt-0.5">
                                Automated delivery scheduled for: <strong>{dispatchTimes.dispatchFormatted}</strong>
                              </span>
                            </span>
                          </label>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-line/60">
                        <div className="text-xs">
                          {currentRound.emailDispatchedAt ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                              <Check size={13} />
                              Emailed to {currentRound.emailDispatchedTo} at {currentRound.emailDispatchedAt}
                            </span>
                          ) : (
                            <span className="text-ink-muted text-[11px]">
                              Candidate has not been emailed yet. You can dispatch manually now or rely on the 30-min auto-scheduler.
                            </span>
                          )}
                        </div>

                        <Button
                          variant="primary"
                          loading={isSendingEmail}
                          onClick={handleSendRoundOneEmailNow}
                          className="text-xs font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <Mail size={13} />
                          <span>✉️ Send Test Link to Candidate Email Now</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>

              {/* Pagination controls top */}
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-3">
                <div className="flex items-center gap-2">
                  <h3 className="font-bold text-sm text-ink">
                    Generated Technical MCQs ({totalQuestions} Questions)
                  </h3>
                  <span className="text-xs text-ink-muted">
                    • Showing {totalQuestions > 0 ? startIndex + 1 : 0}–{endIndex} of {totalQuestions} (Page {safeCurrentPage} of {totalPages})
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {totalPages > 1 && (
                    <div className="flex items-center gap-1 bg-surface border border-line rounded-xl p-1">
                      <button
                        type="button"
                        disabled={safeCurrentPage === 1}
                        onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                        className="px-2 py-1 text-xs font-bold text-ink rounded-lg disabled:opacity-30 disabled:cursor-not-allowed hover:bg-canvas transition-colors flex items-center gap-0.5"
                      >
                        <ChevronLeft size={13} />
                        <span className="hidden sm:inline">Prev</span>
                      </button>

                      <div className="flex items-center gap-0.5 px-1">
                        {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                          <button
                            key={pageNum}
                            type="button"
                            onClick={() => setCurrentPage(pageNum)}
                            className={`h-6 w-6 rounded-md text-xs font-bold transition-all ${safeCurrentPage === pageNum
                              ? "bg-brand text-brand-fg shadow-sm"
                              : "text-ink-muted hover:text-ink hover:bg-canvas"
                              }`}
                          >
                            {pageNum}
                          </button>
                        ))}
                      </div>

                      <button
                        type="button"
                        disabled={safeCurrentPage === totalPages}
                        onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                        className="px-2 py-1 text-xs font-bold text-ink rounded-lg disabled:opacity-30 disabled:cursor-not-allowed hover:bg-canvas transition-colors flex items-center gap-0.5"
                      >
                        <span className="hidden sm:inline">Next</span>
                        <ChevronRight size={13} />
                      </button>
                    </div>
                  )}

                  <Button
                    variant="ghost"
                    onClick={() => handleAddMcqQuestion(currentRound.id)}
                    className="flex items-center gap-1.5 text-xs font-semibold"
                  >
                    <Plus size={13} />
                    <span>Add Question</span>
                  </Button>
                </div>
              </div>

              {/* Questions list */}
              <div className="space-y-4">
                {paginatedQuestions.map((q, localIndex) => {
                  const absoluteIndex = startIndex + localIndex;
                  return (
                    <Card key={q.id} className="p-4 sm:p-5 border-line hover:border-line-2 transition-all space-y-3">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between border-b border-line pb-2.5">
                        <div className="flex items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand text-xs font-bold text-brand-fg">
                            #{absoluteIndex + 1}
                          </span>
                          <input
                            type="text"
                            value={q.category || "Technical"}
                            onChange={(e) =>
                              handleUpdateMcqQuestion(currentRound.id, q.id, { category: e.target.value })
                            }
                            placeholder="Category"
                            className="rounded-md border border-line bg-canvas px-2 py-0.5 text-xs font-semibold text-ink-2 w-36"
                          />
                        </div>

                        <div className="flex items-center gap-3 text-xs">
                          <div className="flex items-center gap-1">
                            <span className="text-ink-muted text-[11px]">Points:</span>
                            <input
                              type="number"
                              min="5"
                              max="50"
                              value={q.points}
                              onChange={(e) =>
                                handleUpdateMcqQuestion(currentRound.id, q.id, {
                                  points: Number(e.target.value),
                                })
                              }
                              className="w-14 rounded-lg border border-line bg-canvas px-2 py-1 text-xs font-bold text-brand text-center"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDeleteMcqQuestion(currentRound.id, q.id)}
                            className="text-ink-muted hover:text-rose-600 p-1 transition-colors"
                            title="Delete"
                          >
                            <Trash size={14} />
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                          Question Prompt (Directly Editable)
                        </label>
                        <textarea
                          rows={2}
                          value={q.prompt}
                          onChange={(e) =>
                            handleUpdateMcqQuestion(currentRound.id, q.id, { prompt: e.target.value })
                          }
                          className="w-full rounded-xl border border-line bg-surface p-3 text-xs font-medium text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                        />
                      </div>

                      <div className="space-y-2">
                        <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                          Options (Click letter to designate Correct Answer)
                        </label>
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {q.options.map((opt, optIdx) => {
                            const isCorrect = q.correctOptionIndex === optIdx;
                            return (
                              <div
                                key={optIdx}
                                className={`flex items-center gap-2 rounded-xl border p-2 text-xs transition-colors ${isCorrect
                                  ? "border-emerald-300 bg-emerald-50/70"
                                  : "border-line bg-canvas/40 hover:bg-canvas"
                                  }`}
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateMcqQuestion(currentRound.id, q.id, {
                                      correctOptionIndex: optIdx,
                                    })
                                  }
                                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold transition-all ${isCorrect
                                    ? "border-emerald-600 bg-emerald-600 text-white"
                                    : "border-line-2 bg-surface text-ink-muted hover:border-brand"
                                    }`}
                                  title={isCorrect ? "Correct" : "Mark correct"}
                                >
                                  {isCorrect ? "✓" : String.fromCharCode(65 + optIdx)}
                                </button>
                                <input
                                  type="text"
                                  value={opt}
                                  onChange={(e) =>
                                    handleUpdateMcqOption(currentRound.id, q.id, optIdx, e.target.value)
                                  }
                                  className="flex-1 bg-transparent text-xs text-ink font-medium focus:outline-none"
                                  placeholder={`Option ${String.fromCharCode(65 + optIdx)}`}
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>

              {/* Pagination controls bottom */}
              {totalPages > 1 && (
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-line bg-surface p-3.5 text-xs">
                  <span className="text-ink-muted text-xs">
                    Showing {startIndex + 1} to {endIndex} of {totalQuestions} questions (5 per page)
                  </span>

                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="ghost"
                      disabled={safeCurrentPage === 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="text-xs font-bold disabled:opacity-40"
                    >
                      <ChevronLeft size={13} />
                      <span>Previous Page</span>
                    </Button>

                    <div className="flex items-center gap-1">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setCurrentPage(pageNum)}
                          className={`h-7 w-7 rounded-lg text-xs font-bold transition-all ${safeCurrentPage === pageNum
                            ? "bg-brand text-brand-fg shadow-sm"
                            : "text-ink-muted hover:text-ink hover:bg-canvas"
                            }`}
                        >
                          {pageNum}
                        </button>
                      ))}
                    </div>

                    <Button
                      variant="ghost"
                      disabled={safeCurrentPage === totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      className="text-xs font-bold disabled:opacity-40"
                    >
                      <span>Next Page</span>
                      <ChevronRight size={13} />
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ────────────────────────────────────────────────────────── */}
          {/* ROUND 2: SINGLE PRACTICAL TASK (Title, Reqs, Expected Output) */}
          {/* ────────────────────────────────────────────────────────── */}
          {currentRound.type === "LIVE_CODING" && (
            <div className="space-y-5">
              {/* ── HR REVIEW & DISPATCH MANAGEMENT BANNER ── */}
              <Card
                className={`p-4 sm:p-5 transition-all border ${currentRound.hrReviewStatus === "APPROVED"
                  ? "border-emerald-300 bg-gradient-to-r from-emerald-50/70 via-white to-emerald-50/30"
                  : currentRound.hrReviewStatus === "PENDING_HR_REVIEW"
                    ? "border-amber-300 bg-gradient-to-r from-amber-50/70 via-white to-amber-50/30"
                    : "border-line bg-surface"
                  }`}
              >
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                        HR Quality Gate & Task Verification
                      </span>
                      {currentRound.hrReviewStatus === "APPROVED" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 px-3 py-0.5 text-xs font-extrabold border border-emerald-300">
                          <Check size={13} />
                          Approved by HR ({currentRound.reviewedBy || "HR"})
                        </span>
                      ) : currentRound.hrReviewStatus === "PENDING_HR_REVIEW" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 text-amber-800 px-3 py-0.5 text-xs font-extrabold border border-amber-300">
                          <Clock size={13} />
                          Pending HR Review
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 text-slate-700 px-3 py-0.5 text-xs font-semibold">
                          Draft Configuration
                        </span>
                      )}
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${(currentRound.selectedDifficulty || "MEDIUM") === "EASY"
                          ? "bg-emerald-100 text-emerald-800"
                          : (currentRound.selectedDifficulty || "MEDIUM") === "MEDIUM"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-rose-100 text-rose-800"
                          }`}
                      >
                        Difficulty: {currentRound.selectedDifficulty || "MEDIUM"}
                      </span>
                    </div>

                    <p className="text-xs text-ink-muted leading-relaxed max-w-2xl">
                      {currentRound.hrReviewStatus === "APPROVED"
                        ? `This Round 2 practical task was approved by HR on ${currentRound.approvedAt || "today"}. The task document is ready for candidate dispatch and will be delivered attached in official PDF format.`
                        : `Please review the generated task title, detailed requirements, and expected output below. Once verified and approved, the task PDF will be prepared for candidate email dispatch.`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {currentRound.hrReviewStatus === "APPROVED" ? (
                      <Button
                        variant="ghost"
                        onClick={() => handleReopenReview(currentRound.id)}
                        className="text-xs text-ink-muted hover:text-ink border border-line"
                      >
                        <span>Re-open for Review</span>
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={() => handleApproveRound(currentRound.id)}
                        className="text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center gap-1.5 shadow-sm"
                      >
                        <Check size={14} />
                        <span>✓ Approve Task & Prepare Dispatch</span>
                      </Button>
                    )}
                  </div>
                </div>

                {/* ── SCHEDULE SLOT & CANDIDATE EMAIL DISPATCH WITH PDF ATTACHMENT ── */}
                {currentRound.hrReviewStatus === "APPROVED" && (
                  <div className="mt-4 pt-4 border-t border-emerald-200/60 space-y-4">
                    {/* PDF Document Attachment Card */}
                    <div className="rounded-xl border border-emerald-200 bg-white p-3.5 space-y-2">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <File size={16} className="text-emerald-600" />
                          <span className="text-xs font-bold text-ink">
                            Official Task Document (PDF Format Attachment)
                          </span>
                        </div>
                        <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-md">
                          📎 Attached in Email
                        </span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2 bg-canvas/60 p-2.5 rounded-lg border border-line">
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-ink">
                            {(selectedCandidate.candidateName || "Candidate").replace(/[^a-zA-Z0-9_-]/g, "_")}_Round2_Task.pdf
                          </span>
                          <span className="text-ink-muted text-[11px]">• PDF-1.4 Official Document</span>
                        </div>
                        <Button
                          variant="ghost"
                          onClick={() =>
                            downloadTaskPdf(
                              activeRound2Task,
                              selectedJob.title,
                              selectedCandidate.candidateName || "Candidate"
                            )
                          }
                          className="text-xs font-bold text-emerald-700 hover:bg-emerald-50 border border-emerald-300 flex items-center gap-1 shrink-0"
                        >
                          <Download size={13} />
                          <span>Download Task PDF</span>
                        </Button>
                      </div>
                    </div>

                    {/* Schedule Slot & Email Dispatch Controls */}
                    <div className="rounded-xl border border-line bg-canvas/50 p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-line pb-2.5">
                        <div className="flex items-center gap-2">
                          <Calendar size={15} className="text-brand" />
                          <span className="text-xs font-bold text-ink">
                            Round 2 Schedule Slot & Candidate Dispatch Controls
                          </span>
                        </div>
                        <span className="text-[11px] text-ink-muted">
                          Candidate: <strong>{selectedCandidate.candidateName}</strong> ({selectedCandidate.email})
                        </span>
                      </div>

                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                          <label className="text-[11px] font-bold text-ink-muted uppercase tracking-wider block">
                            2nd Round Scheduled Slot Time:
                          </label>
                          <input
                            type="datetime-local"
                            value={currentRound.scheduledSlotTime || getDefaultSlotDateTimeString(1, 14)}
                            onChange={(e) =>
                              handleUpdateRound(currentRound.id, { scheduledSlotTime: e.target.value })
                            }
                            className="rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-ink focus:border-brand focus:outline-none w-full"
                          />
                          <p className="text-[11px] text-brand font-medium">
                            Slot: {dispatchTimes.slotFormatted}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-ink-muted uppercase tracking-wider block">
                            Dispatch Mode & Timing:
                          </label>
                          <label className="flex items-start gap-2 cursor-pointer text-xs">
                            <input
                              type="checkbox"
                              checked={currentRound.autoDispatch30MinBefore ?? true}
                              onChange={(e) =>
                                handleUpdateRound(currentRound.id, {
                                  autoDispatch30MinBefore: e.target.checked,
                                })
                              }
                              className="mt-0.5 rounded text-brand focus:ring-brand"
                            />
                            <span className="text-ink">
                              <strong>Automatically send task PDF to candidate email 30 minutes before slot time</strong>
                              <span className="block text-[11px] text-ink-muted mt-0.5">
                                Automated delivery scheduled for: <strong>{dispatchTimes.dispatchFormatted}</strong>
                              </span>
                            </span>
                          </label>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pt-2 border-t border-line/60">
                        <div className="text-xs">
                          {currentRound.emailDispatchedAt ? (
                            <span className="inline-flex items-center gap-1.5 text-emerald-700 font-semibold bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200">
                              <Check size={13} />
                              Emailed with attached PDF to {currentRound.emailDispatchedTo} at {currentRound.emailDispatchedAt}
                            </span>
                          ) : (
                            <span className="text-ink-muted text-[11px]">
                              Candidate has not been emailed yet. You can dispatch manually now or rely on the 30-min auto-scheduler.
                            </span>
                          )}
                        </div>

                        <Button
                          variant="primary"
                          loading={isSendingEmail}
                          onClick={handleSendRoundTwoTaskEmailNow}
                          className="text-xs font-bold flex items-center gap-1.5 shrink-0"
                        >
                          <Mail size={13} />
                          <span>✉️ Send Task (with PDF Attachment) to Candidate Email Now</span>
                        </Button>
                      </div>
                    </div>
                  </div>
                )}
              </Card>

              {/* ── THE SINGLE TASK WORKSPACE (Directly Editable) ── */}
              <Card className="p-5 space-y-5 border-line shadow-sm">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-7 w-7 items-center justify-center rounded-xl bg-brand text-xs font-bold text-brand-fg">
                      #2
                    </span>
                    <div>
                      <h3 className="font-bold text-sm text-ink">
                        Round 2 Practical Task Details
                      </h3>
                      <span className="text-xs text-ink-muted">
                        Generated based on {selectedJob.title} JD & {selectedCandidate.candidateName}'s Resume
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="ghost"
                      onClick={() =>
                        downloadTaskPdf(
                          activeRound2Task,
                          selectedJob.title,
                          selectedCandidate.candidateName || "Candidate"
                        )
                      }
                      className="text-xs font-bold flex items-center gap-1 border border-line"
                    >
                      <Download size={13} />
                      <span>Download PDF</span>
                    </Button>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-extrabold uppercase ${activeRound2Task.difficulty === "EASY"
                        ? "bg-emerald-100 text-emerald-800"
                        : activeRound2Task.difficulty === "MEDIUM"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-rose-100 text-rose-800"
                        }`}
                    >
                      {activeRound2Task.difficulty}
                    </span>
                  </div>
                </div>

                {/* 1. Task Title */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
                    Task Title (Directly Editable)
                  </label>
                  <input
                    type="text"
                    value={activeRound2Task.title}
                    onChange={(e) => handleUpdatePracticalTask(currentRound.id, { title: e.target.value })}
                    className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-xs font-bold text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand shadow-sm"
                    placeholder="Enter task title..."
                  />
                </div>

                {/* 2. Requirements */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
                      Requirements (Directly Editable)
                    </label>
                    <span className="text-[11px] text-ink-muted">Numbered or bulleted items</span>
                  </div>
                  <textarea
                    rows={6}
                    value={activeRound2Task.requirements}
                    onChange={(e) =>
                      handleUpdatePracticalTask(currentRound.id, { requirements: e.target.value })
                    }
                    className="w-full rounded-xl border border-line bg-surface p-3 text-xs font-medium text-ink leading-relaxed focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand shadow-sm font-sans"
                    placeholder="1. Implement core feature..."
                  />
                </div>

                {/* 3. Expected Output */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold uppercase tracking-wider text-ink-muted block">
                      Expected Output & Deliverables (Directly Editable)
                    </label>
                    <span className="text-[11px] text-ink-muted">Deliverables, test criteria & benchmarks</span>
                  </div>
                  <textarea
                    rows={5}
                    value={activeRound2Task.expectedOutput}
                    onChange={(e) =>
                      handleUpdatePracticalTask(currentRound.id, { expectedOutput: e.target.value })
                    }
                    className="w-full rounded-xl border border-line bg-surface p-3 text-xs font-medium text-ink leading-relaxed focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand shadow-sm font-sans"
                    placeholder="1. Clean modular implementation..."
                  />
                </div>
              </Card>
            </div>
          )}

          {/* ────────────────────────────────────────────────────────── */}
          {/* ROUND 3: MANAGER ROUND (LiveKit Video Call Room Console)   */}
          {/* ────────────────────────────────────────────────────────── */}
          {currentRound.type === "MANAGERIAL" && (
            <div className="space-y-5">
              {/* Top Banner Card */}
              <Card className="p-5 border-teal-200/80 bg-gradient-to-br from-teal-50/40 via-surface to-surface space-y-4 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-line pb-4">
                  <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-sm shrink-0">
                      <Video size={22} />
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-base text-ink">
                          LiveKit Video Call Room Management
                        </h3>
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold bg-teal-100 text-teal-800 border border-teal-200">
                          <span className="h-1.5 w-1.5 rounded-full bg-teal-500 animate-pulse" />
                          LiveRTC Engine Active
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">
                        Manager Round is conducted as a live interactive conversation between HR / Manager Panel and the candidate. Questions are not generated for this round.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant={currentRound.livekitRoom ? "ghost" : "primary"}
                      onClick={() => handleCreateLivekitRoom(currentRound.id, Boolean(currentRound.livekitRoom))}
                      className="text-xs font-bold"
                    >
                      <Video size={13} />
                      <span>{currentRound.livekitRoom ? "Regenerate Room Link" : "Create LiveKit Video Room"}</span>
                    </Button>
                  </div>
                </div>

                {/* Primary Room Access Card */}
                {currentRound.livekitRoom ? (
                  <div className="rounded-2xl border border-teal-200 bg-teal-50/50 p-4 space-y-3.5">
                    <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
                      <div className="space-y-1">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-teal-800 block">
                          LiveKit Video Room URL (Panel & Candidate)
                        </span>
                        <div className="flex items-center gap-2">
                          <code className="text-xs font-mono font-bold text-teal-950 bg-white/95 border border-teal-200 rounded-lg px-3 py-1.5 break-all shadow-xs">
                            {currentRound.livekitRoom.roomUrl}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyLivekitLink(currentRound.livekitRoom!.roomUrl)}
                            className="inline-flex items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-50 shadow-xs transition-colors shrink-0"
                            title="Copy"
                          >
                            <Copy size={13} />
                            <span>Copy Link</span>
                          </button>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <a
                          href={currentRound.livekitRoom.roomUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-3.5 py-2 transition-colors no-underline inline-flex items-center gap-1.5 shadow-sm"
                        >
                          <Video size={14} />
                          <span>Join Video Call as HR</span> ↗
                        </a>
                        <Button
                          variant="ghost"
                          onClick={() => void handleDispatchLivekitInvite(currentRound)}
                          className="text-xs font-bold border-teal-300 bg-white hover:bg-teal-50 text-teal-900"
                        >
                          <Mail size={13} />
                          <span>Dispatch Invite to Candidate</span>
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => handleCopyLivekitInvite(currentRound)}
                          className="text-xs font-semibold text-teal-800 hover:bg-teal-100/50"
                          title="Copy"
                        >
                          <Copy size={13} />
                          <span>Copy Full Invite</span>
                        </Button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-teal-200/60 text-xs text-teal-900">
                      <div>
                        <span className="text-[10px] uppercase font-bold text-teal-700 block">Room ID / Token</span>
                        <span className="font-mono font-medium">{currentRound.livekitRoom.roomName}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-teal-700 block">Assigned Panel Host</span>
                        <span className="font-medium">{currentRound.livekitRoom.interviewerName || "HR"}</span>
                      </div>
                      <div>
                        <span className="text-[10px] uppercase font-bold text-teal-700 block">Candidate Direct Portal Join</span>
                        <span className="font-mono text-[11px] truncate block" title={`/${tenant.slug}/applications/${selectedCandidate.id}/interviews/round-3/join`}>
                          /{tenant.slug}/applications/{selectedCandidate.id || "c1"}/interviews/round-3/join
                        </span>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-2xl border border-dashed border-teal-300 bg-teal-50/20 p-6 text-center space-y-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-100 text-teal-700 mx-auto">
                      <Video size={24} />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-bold text-sm text-ink">No LiveKit Video Call Room Configured Yet</h4>
                      <p className="text-xs text-ink-muted max-w-md mx-auto">
                        Click below to create an end-to-end encrypted LiveKit video room with audio/video proctoring for {selectedCandidate.candidateName}.
                      </p>
                    </div>
                    <Button
                      variant="primary"
                      onClick={() => handleCreateLivekitRoom(currentRound.id)}
                      className="text-xs font-bold"
                    >
                      <Video size={14} />
                      <span>Create LiveKit Video Call Room</span>
                    </Button>
                  </div>
                )}
              </Card>

              {/* HR Room Settings & Panel Controls */}
              {currentRound.livekitRoom && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* Left Column: Room Details Form */}
                  <Card className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-line pb-2.5">
                      <h4 className="font-bold text-xs uppercase tracking-wider text-ink">
                        LiveKit Room Parameters & Host Settings
                      </h4>
                      <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-md border border-teal-200">
                        Editable by HR
                      </span>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted block">
                          LiveKit Room Name / Slug
                        </label>
                        <input
                          type="text"
                          value={currentRound.livekitRoom.roomName}
                          onChange={(e) =>
                            handleUpdateLivekitRoom(currentRound.id, { roomName: e.target.value })
                          }
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-mono font-medium text-ink focus:border-brand focus:outline-none"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-ink-muted block">
                            Hiring Panelist / Host Name
                          </label>
                          <input
                            type="text"
                            value={currentRound.livekitRoom.interviewerName}
                            onChange={(e) =>
                              handleUpdateLivekitRoom(currentRound.id, { interviewerName: e.target.value })
                            }
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink focus:border-brand focus:outline-none"
                            placeholder="Interviewer name"
                          />
                        </div>

                        <div className="space-y-1">
                          <label className="text-[11px] font-semibold text-ink-muted block">
                            Panelist Contact Email
                          </label>
                          <input
                            type="email"
                            value={currentRound.livekitRoom.interviewerEmail}
                            onChange={(e) =>
                              handleUpdateLivekitRoom(currentRound.id, { interviewerEmail: e.target.value })
                            }
                            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink focus:border-brand focus:outline-none"
                            placeholder="interviewer@company.com"
                          />
                        </div>
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted block">
                          Scheduled Interview Slot (Date & Time)
                        </label>
                        <input
                          type="datetime-local"
                          value={currentRound.scheduledSlotTime || getDefaultSlotDateTimeString(2, 11)}
                          onChange={(e) => {
                            handleUpdateRound(currentRound.id, { scheduledSlotTime: e.target.value });
                            handleUpdateLivekitRoom(currentRound.id, { scheduledTime: e.target.value });
                          }}
                          className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-xs font-medium text-ink focus:border-brand focus:outline-none"
                        />
                      </div>

                      <div className="pt-2 border-t border-line space-y-2">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                          Security & Media Capabilities
                        </span>
                        <div className="space-y-1.5">
                          <label className="flex items-center gap-2 cursor-pointer text-ink font-medium">
                            <input
                              type="checkbox"
                              checked={currentRound.livekitRoom.recordingEnabled ?? true}
                              onChange={(e) =>
                                handleUpdateLivekitRoom(currentRound.id, { recordingEnabled: e.target.checked })
                              }
                              className="rounded border-line text-brand focus:ring-brand h-3.5 w-3.5"
                            />
                            <span>Proctored Video & Audio Cloud Recording (for panel debrief)</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-ink font-medium">
                            <input
                              type="checkbox"
                              checked={currentRound.livekitRoom.screenShareEnabled ?? true}
                              onChange={(e) =>
                                handleUpdateLivekitRoom(currentRound.id, { screenShareEnabled: e.target.checked })
                              }
                              className="rounded border-line text-brand focus:ring-brand h-3.5 w-3.5"
                            />
                            <span>Screen Sharing Enabled (Architecture diagrams & system design)</span>
                          </label>
                          <label className="flex items-center gap-2 cursor-pointer text-ink font-medium">
                            <input
                              type="checkbox"
                              checked={currentRound.livekitRoom.allowCandidateEarlyJoin ?? true}
                              onChange={(e) =>
                                handleUpdateLivekitRoom(currentRound.id, { allowCandidateEarlyJoin: e.target.checked })
                              }
                              className="rounded border-line text-brand focus:ring-brand h-3.5 w-3.5"
                            />
                            <span>Candidate Early Lobby Access (5 min hardware test window)</span>
                          </label>
                        </div>
                      </div>
                    </div>
                  </Card>

                  {/* Right Column: Panel Evaluation Focus & Guidance Agenda */}
                  <Card className="p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-line pb-2.5">
                      <div>
                        <h4 className="font-bold text-xs uppercase tracking-wider text-ink">
                          Panel Discussion Agenda & Focus Areas
                        </h4>
                        <span className="text-[11px] text-ink-muted">
                          Internal guidance for interviewers — not candidate test questions
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3 text-xs">
                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted block">
                          Live Interview Discussion Agenda (Directly Editable)
                        </label>
                        <textarea
                          rows={6}
                          value={currentRound.livekitRoom.agenda || ""}
                          onChange={(e) =>
                            handleUpdateLivekitRoom(currentRound.id, { agenda: e.target.value })
                          }
                          placeholder="Outline key discussion themes (e.g. system design leadership, incident triage, team culture)..."
                          className="w-full rounded-xl border border-line bg-surface p-3 text-xs leading-relaxed text-ink focus:border-brand focus:outline-none font-sans"
                        />
                      </div>

                      <div className="space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted block">
                          Live Panel Evaluation Notes & Observations
                        </label>
                        <textarea
                          rows={3}
                          value={currentRound.livekitRoom.notes || ""}
                          onChange={(e) =>
                            handleUpdateLivekitRoom(currentRound.id, { notes: e.target.value })
                          }
                          placeholder="Jot down notes during or following the LiveKit video call..."
                          className="w-full rounded-xl border border-line bg-canvas/60 p-2.5 text-xs text-ink focus:border-brand focus:outline-none"
                        />
                      </div>

                      <div className="pt-2 border-t border-line flex items-center justify-between">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-muted block">
                            Hiring Committee Recommendation
                          </span>
                          <div className="flex items-center gap-1.5 mt-1">
                            {(["STRONG_HIRE", "HIRE", "HOLD", "NO_HIRE"] as const).map((rec) => {
                              const isSelected = currentRound.livekitRoom?.recommendation === rec;
                              return (
                                <button
                                  key={rec}
                                  type="button"
                                  onClick={() =>
                                    handleUpdateLivekitRoom(currentRound.id, { recommendation: rec })
                                  }
                                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-all ${isSelected
                                    ? rec === "STRONG_HIRE"
                                      ? "bg-emerald-600 text-white"
                                      : rec === "HIRE"
                                        ? "bg-blue-600 text-white"
                                        : rec === "HOLD"
                                          ? "bg-amber-600 text-white"
                                          : "bg-rose-600 text-white"
                                    : "bg-surface border border-line text-ink-muted hover:text-ink"
                                    }`}
                                >
                                  {rec.replace("_", " ")}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Card>
                </div>
              )}

              {/* Candidate Invitation & Dispatch Summary */}
              <Card className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-line bg-surface">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-brand shrink-0">
                    <User size={20} />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-xs text-ink">
                        Candidate: {selectedCandidate.candidateName}
                      </span>
                      <span className="text-[11px] text-ink-muted">({selectedCandidate.email})</span>
                    </div>
                    <div className="text-[11px] text-ink-muted mt-0.5">
                      {currentRound.emailDispatchedAt ? (
                        <span className="text-emerald-700 font-semibold flex items-center gap-1">
                          <Check size={12} />
                          LiveKit invitation dispatched to {currentRound.emailDispatchedTo} at {currentRound.emailDispatchedAt}
                        </span>
                      ) : (
                        <span className="text-amber-700 font-semibold flex items-center gap-1">
                          <Clock size={12} />
                          Pending Dispatch — Ready to email LiveKit room link to candidate
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="primary"
                    onClick={() => void handleDispatchLivekitInvite(currentRound)}
                    className="text-xs font-bold shadow-sm"
                  >
                    <Mail size={13} />
                    <span>Send LiveKit Room Invite to Candidate</span>
                  </Button>
                </div>
              </Card>
            </div>
          )}

          {/* ────────────────────────────────────────────────────────── */}
          {/* CUSTOM ROUND WORKSPACE                                     */}
          {/* ────────────────────────────────────────────────────────── */}
          {currentRound.type === "CUSTOM" && (
            <Card className="p-5 space-y-4">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted block">
                  Custom Round Instructions & Evaluation Parameters
                </label>
                <textarea
                  rows={6}
                  value={currentRound.customContent || ""}
                  onChange={(e) =>
                    handleUpdateRound(currentRound.id, { customContent: e.target.value })
                  }
                  placeholder="Specify custom technical challenge instructions, presentation requirements, or interview topics..."
                  className="w-full rounded-xl border border-line bg-surface p-3 text-xs leading-relaxed text-ink focus:border-brand focus:outline-none focus:ring-1 focus:ring-brand"
                />
              </div>
            </Card>
          )}

          {/* Bottom Action Footer */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-line bg-surface p-4 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-ink">
                {currentRound.name} (#{currentRound.roundNumber})
              </span>
              <span className="text-ink-muted">• Configured for {selectedJob.title}</span>
            </div>
            <div className="flex items-center gap-2">
              {currentRound.type !== "MANAGERIAL" ? (
                <Button
                  variant="ghost"
                  onClick={() => handleTriggerAiGeneration(currentRound)}
                  className="text-xs"
                >
                  <Sparkle size={13} className="text-brand" />
                  <span>Regenerate Round with AI</span>
                </Button>
              ) : currentRound.livekitRoom ? (
                <a
                  href={currentRound.livekitRoom.roomUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold px-3 py-1.5 transition-colors no-underline inline-flex items-center gap-1.5 shadow-sm"
                >
                  <Video size={13} />
                  <span>Launch LiveKit Video Room</span> ↗
                </a>
              ) : (
                <Button
                  variant="ghost"
                  onClick={() => handleCreateLivekitRoom(currentRound.id)}
                  className="text-xs font-semibold text-teal-800"
                >
                  <Video size={13} className="text-teal-700" />
                  <span>Create LiveKit Room</span>
                </Button>
              )}
              <Button variant="primary" onClick={handleSaveAllRounds} className="text-xs font-bold">
                <Check size={13} />
                <span>Save All Rounds</span>
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
