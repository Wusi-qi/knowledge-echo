const write = (level, message, fields = {}) => {
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...fields
  };
  const line = `${JSON.stringify(entry)}\n`;
  if (level === "error") process.stderr.write(line);
  else process.stdout.write(line);
};

export const logger = {
  info: (message, fields) => write("info", message, fields),
  warn: (message, fields) => write("warn", message, fields),
  error: (message, fields) => write("error", message, fields)
};
