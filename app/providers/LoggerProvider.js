import { ConsoleLogger } from '../loggers/ConsoleLogger.js';
import { CsvFileLogger } from '../loggers/CsvFileLogger.js';
import { LoglevelLogger } from '../loggers/LoglevelLogger.js';
import { MultiLogger } from '../loggers/MultiLogger.js';

/** Composition-root factory for @api/logger/Logger.js implementations. */
export class LoggerProvider {
  provideConsoleLogger(minLevel) {
    return new ConsoleLogger(minLevel);
  }

  provideCsvFileLogger() {
    return new CsvFileLogger();
  }

  provideLoglevelLogger(level) {
    return new LoglevelLogger(level);
  }

  provideMultiLogger(loggers) {
    return new MultiLogger(loggers);
  }
}

export const loggerProvider = new LoggerProvider();
