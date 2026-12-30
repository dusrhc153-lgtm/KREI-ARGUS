package io.github.dusrhc153.argus;

import android.app.job.JobParameters;
import android.app.job.JobService;

/** 2시간마다 새 시세를 받아 잠금화면 시세를 바꿈 */
public class LockJob extends JobService {
  @Override public boolean onStartJob(final JobParameters p) {
    new Thread() { @Override public void run() { try { Lock.show(LockJob.this, Data.load(LockJob.this)); } finally { jobFinished(p, false); } } }.start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return false; }
}
