import contextlib
import io
import json
import os
import sys


class Sink(io.TextIOBase):
    def write(self, value):
        return len(value)


def main():
    data = json.load(sys.stdin)
    output = sys.stdout
    namespace = {"__name__": "solution", "__file__": "solution.py"}
    # Preserve the original transport and discard incidental print output.
    with contextlib.redirect_stdout(Sink()), contextlib.redirect_stderr(Sink()):
        exec(compile(data["source"], "solution.py", "exec"), namespace)
        value = namespace["solve"](data["input"])
        result = json.dumps(value, allow_nan=False, separators=(",", ":"))
    output.write(result)
    output.flush()


try:
    main()
except BaseException:
    os._exit(1)
