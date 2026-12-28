const examples = { zig: {}, c: {}, cpp: {} };
const exampleGroups = [
  "Basics",
  "I/O",
  "Algorithms",
  "Data structures",
  "Threads",
  "Tasks",
  "Safety",
];
const safetySections = ["Errors", "Memory", "Arithmetic", "Concurrency"];
const failure = { hint: "Expected runtime error" };
const leak = { hint: "Expected leak report" };
const race = { hint: "No data race detector" };
const threaded = { threads: true };
function add(lang, group, name, options, source) {
  if (!source || examples[lang][name])
    throw Error("Invalid example " + lang + "/" + name);
  const section = safetySections.includes(group) ? group : "";
  examples[lang][name] = {
    group: section ? "Safety" : group,
    section,
    source: source.trimEnd() + "\n",
    threads: group === "Concurrency",
    ...options,
  };
}

const raceNote = `// Intentional data race. The playground has no data race detector.
// Both workers update the same counter without synchronization.
// Increments can be lost. Even a total of 2000 can hide the race.
// See "Shared counter" for a safe version using atomic increments.`;

add(
  "zig",
  "Basics",
  "Hello, Zig",
  null,
  `const std = @import("std");

pub fn main(init: std.process.Init) !void {
    const values = [_]u32{ 3, 5, 8, 13 };
    var total: u32 = 0;

    for (values) |value| {
        total += value;
    }

    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    try stdout.interface.print("Hello, Zig!\\nSum = {d}\\n", .{total});
}
`,
);
add(
  "zig",
  "Memory",
  "Bounds check",
  failure,
  `fn readAt(index: usize) u8 {
    const values = [_]u8{ 4, 8, 16 };
    return values[index];
}

pub fn main() void {
    _ = readAt(3);
}
`,
);

add(
  "zig",
  "Errors",
  "Error return",
  failure,
  `fn checkPort(port: u16) !void {
    if (port == 0) return error.InvalidPort;
}

fn connect(port: u16) !void {
    try checkPort(port);
}

pub fn main() !void {
    try connect(0);
}
`,
);

add(
  "zig",
  "Memory",
  "Use after free",
  failure,
  `const std = @import("std");

pub fn main(init: std.process.Init) !void {
    const bytes = try init.gpa.alloc(u8, 24);
    init.gpa.free(bytes);
    bytes[0] = 42;
}
`,
);

add(
  "zig",
  "Memory",
  "Stack overflow via pointer",
  failure,
  `fn write(bytes: [*]u8, index: usize) void {
    bytes[index] = 42;
}

pub fn main() u8 {
    var bytes: [4]u8 = @splat(1);
    write(&bytes, 4);
    return bytes[0];
}
`,
);
add(
  "zig",
  "Memory",
  "Memory leak",
  leak,
  `const std = @import("std");

pub fn main(init: std.process.Init) !void {
    _ = try init.gpa.alloc(u8, 24);
}
`,
);
add(
  "zig",
  "Errors",
  "Explicit panic",
  failure,
  `fn launch() void {
    @panic("Engine unavailable");
}

pub fn main() void {
    launch();
}
`,
);

add(
  "c",
  "Basics",
  "Hello, C",
  null,
  `#include <stdio.h>

int main(void) {
    const int values[] = {3, 5, 8, 13};
    int total = 0;
    for (size_t i = 0; i < sizeof values / sizeof values[0]; ++i) {
        total += values[i];
    }

    puts("Hello, C!");
    printf("Sum = %d\\n", total);
    return 0;
}
`,
);

add(
  "cpp",
  "Basics",
  "Hello, C++",
  null,
  `#include <iostream>
#include <vector>

int main() {
    std::vector<int> values{3, 5, 8, 13};
    int sum = 0;
    for (int value : values) {
        sum += value;
    }
    std::cout << "Hello, C++!\\n";
    std::cout << "Sum = " << sum << '\\n';
}
`,
);

add(
  "zig",
  "Basics",
  "Inline for and comptime",
  null,
  String.raw`const std = @import("std");

noinline fn increment(input: i32) i32 {
    return input + 1; // Expand frame #1 to see n in the caller.
}

pub fn main() void {
    comptime {
        var expected: i32 = 0;
        for (1..4) |n| {
            expected += @as(i32, @intCast(n)) + 1;
        } // Break here to inspect each sum during compilation.
        if (expected != 9) @compileError("Unexpected sum");
    }

    var total: i32 = 0;
    inline for (.{ 1, 2, 3 }) |n| {
        total += increment(n); // Step over, then check total at the brace.
    }
    if (@sizeOf(usize) == 8) {
        total += 100; // Omitted on wasm32.
    } else {
        std.debug.print("Total = {d}\n", .{total});
    }
}`,
);

add(
  "zig",
  "Basics",
  "Program arguments",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !void {
    // Try --name "Ada Lovelace" 42 in the Arguments field.
    const args = try init.minimal.args.toSlice(init.arena.allocator());
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    for (args, 0..) |arg, i|
        try stdout.interface.print("[{d}] {s}\n", .{ i, arg });
}`,
);

add(
  "c",
  "Basics",
  "Program arguments",
  null,
  String.raw`#include <stdio.h>

int main(int argc, char **argv) {
    // Try --name "Ada Lovelace" 42 in the Arguments field.
    for (int i = 0; i < argc; ++i)
        printf("[%d] %s\n", i, argv[i]);
}`,
);

add(
  "cpp",
  "Basics",
  "Program arguments",
  null,
  String.raw`#include <iostream>

int main(int argc, char **argv) {
    // Try --name "Ada Lovelace" 42 in the Arguments field.
    for (int i = 0; i < argc; ++i)
        std::cout << '[' << i << "] " << argv[i] << '\n';
}`,
);

add(
  "zig",
  "Basics",
  "Handle an error",
  null,
  String.raw`const std = @import("std");

fn checkPort(port: u16) !void {
    if (port == 0) return error.InvalidPort;
}

pub fn main(init: std.process.Init) !void {
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    checkPort(0) catch {
        try stdout.interface.writeAll("Caught: Invalid port\n");
        return;
    };
    try stdout.interface.writeAll("Port accepted\n");
}`,
);

add(
  "c",
  "Basics",
  "Handle an error",
  null,
  String.raw`#include <stdio.h>

static int check_port(unsigned short port) {
    return port == 0 ? -1 : 0;
}

int main(void) {
    if (check_port(0) != 0) {
        puts("Caught: Invalid port");
        return 0;
    }
    puts("Port accepted");
}`,
);

add(
  "cpp",
  "Basics",
  "Catch an exception",
  null,
  `#include <iostream>
#include <stdexcept>

int main() {
    try {
        throw std::runtime_error("Invalid port");
    } catch (const std::exception& error) {
        std::cout << "Caught: " << error.what() << '\\n';
    }
}
`,
);

add(
  "c",
  "I/O",
  "Standard input",
  null,
  `#include <stdio.h>

int main(void) {
    // Enter two integers on one line or on separate lines.
    int a, b;
    if (scanf("%d %d", &a, &b) != 2) {
        puts("Enter two integers in Standard input.");
        return 1;
    }
    printf("Sum = %lld\\n", (long long)a + b);
    return 0;
}
`,
);

add(
  "c",
  "I/O",
  "Live input",
  null,
  `#include <stdio.h>
#include <stdlib.h>

int main(void) {
    char *line = NULL;
    size_t capacity = 0;

    puts("Send a line, or EOF to finish.");
    for (;;) {
        printf("> ");
        fflush(stdout);
        const ssize_t length = getline(&line, &capacity, stdin);
        if (length < 0) break;
        if (length && line[length - 1] == '\\n') line[length - 1] = '\\0';
        printf("Received: %s\\n", line);
    }
    free(line);
    puts("Goodbye!");
    return 0;
}
`,
);

add(
  "c",
  "I/O",
  "Read a file",
  null,
  `#include <stdio.h>

int main(void) {
    // Run once, edit message.txt in Files, then run again.
    FILE *file = fopen("message.txt", "a+");
    if (!file) return 1;

    if (fseek(file, 0, SEEK_END) == 0 && ftell(file) == 0)
        fputs("Hello from message.txt!\\n", file);

    rewind(file);
    int ch;
    while ((ch = fgetc(file)) != EOF)
        putchar(ch);
    fclose(file);
}
`,
);

add(
  "c",
  "Memory",
  "Use after free",
  failure,
  `#include <stdlib.h>

int main(void) {
    int *p = malloc(sizeof *p);
    if (!p) return 1;
    *p = 42;
    free(p);
    return *p;
}
`,
);
add(
  "cpp",
  "Errors",
  "Uncaught exception",
  failure,
  `#include <stdexcept>

int main() {
    throw std::runtime_error("Invalid port");
}
`,
);

add(
  "cpp",
  "Memory",
  "Heap out of bounds",
  failure,
  `void fill(int* values, int count) {
    for (int i = 0; i <= count; ++i) {
        values[i] = i;
    }
}

int main() {
    int* data = new int[3];
    fill(data, 3);
    delete[] data;
}
`,
);

add(
  "zig",
  "I/O",
  "Standard input",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !u8 {
    // Enter two integers on one line or on separate lines.
    var buffer: [256]u8 = undefined;
    var stdin = std.Io.File.stdin().readerStreaming(init.io, &buffer);
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    var numbers: [2]i32 = undefined;
    var count: usize = 0;

    read: while (count < numbers.len) {
        var line = std.Io.Writer.Allocating.init(init.gpa);
        defer line.deinit();
        _ = try stdin.interface.streamDelimiterEnding(&line.writer, '\n');
        const eof = stdin.interface.bufferedLen() == 0;
        if (!eof) stdin.interface.toss(1); // Consume the newline.

        var words = std.mem.tokenizeAny(u8, line.written(), " \t\r");
        while (words.next()) |word| {
            numbers[count] = std.fmt.parseInt(i32, word, 10) catch break :read;
            count += 1;
            if (count == numbers.len) break;
        }
        if (eof) break;
    }
    if (count != 2) {
        try stdout.interface.writeAll("Enter two integers in Standard input.\n");
        return 1;
    }
    const sum = @as(i64, numbers[0]) + numbers[1];
    try stdout.interface.print("Sum = {d}\n", .{sum});
    return 0;
}`,
);

add(
  "cpp",
  "I/O",
  "Standard input",
  null,
  String.raw`#include <iostream>

int main() {
    // Enter two integers on one line or on separate lines.
    int a, b;
    if (!(std::cin >> a >> b)) {
        std::cout << "Enter two integers in Standard input.\n";
        return 1;
    }
    std::cout << "Sum = " << static_cast<long long>(a) + b << '\n';
}`,
);

add(
  "zig",
  "I/O",
  "Live input",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !void {
    var buffer: [256]u8 = undefined;
    var stdin = std.Io.File.stdin().readerStreaming(init.io, &buffer);
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    const in = &stdin.interface;
    const out = &stdout.interface;

    try out.writeAll("Send a line, or EOF to finish.\n");
    while (true) {
        try out.writeAll("> ");
        var line = std.Io.Writer.Allocating.init(init.gpa);
        defer line.deinit();
        const n = try in.streamDelimiterEnding(&line.writer, '\n');
        if (in.bufferedLen() != 0) {
            in.toss(1); // Consume the newline, including on an empty line.
        } else if (n == 0) break;
        try out.print("Received: {s}\n", .{line.written()});
    }
    try out.writeAll("Goodbye!\n");
}`,
);

add(
  "cpp",
  "I/O",
  "Live input",
  null,
  String.raw`#include <iostream>
#include <string>

int main() {
    std::cout << "Send a line, or EOF to finish.\n";
    std::string line;
    for (;;) {
        std::cout << "> " << std::flush;
        if (!std::getline(std::cin, line)) break;
        std::cout << "Received: " << line << '\n';
    }
    std::cout << "Goodbye!\n";
}`,
);

add(
  "cpp",
  "I/O",
  "Read a file",
  null,
  String.raw`#include <fstream>
#include <iostream>

int main() {
    // Run once, edit message.txt in Files, then run again.
    std::fstream file("message.txt", std::ios::in | std::ios::out | std::ios::app);
    if (!file) return 1;
    file.seekg(0, std::ios::end);
    if (file.tellg() == 0) file << "Hello from message.txt!\n";
    file.seekg(0);
    std::cout << file.rdbuf();
}`,
);

add(
  "zig",
  "I/O",
  "Read a file",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !void {
    // Run once, edit message.txt in Files, then run again.
    const dir = std.Io.Dir.cwd();
    const path = "message.txt";
    const file = try dir.createFile(init.io, path, .{ .truncate = false });
    file.close(init.io);

    const data = try dir.readFileAlloc(init.io, path, init.gpa, .unlimited);
    defer init.gpa.free(data);
    const greeting = "Hello from message.txt!\n";
    if (data.len == 0)
        try dir.writeFile(init.io, .{ .sub_path = path, .data = greeting });

    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    try stdout.interface.writeAll(if (data.len == 0) greeting else data);
}`,
);

// Small working programs. Keep the stream order visible in all three languages.
add(
  "zig",
  "I/O",
  "Buffered streams",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !void {
    var buffer: [64]u8 = undefined;
    var stdout = std.Io.File.stdout().writer(init.io, &buffer);
    const out = &stdout.interface;

    try out.writeAll("stdout: buffered\n");
    std.debug.print("stderr: before flush\n", .{});
    try out.flush(); // Move this up one line to change the order.
    std.debug.print("stderr: after flush\n", .{});
}`,
);

add(
  "c",
  "I/O",
  "Buffered streams",
  null,
  String.raw`#include <stdio.h>

int main(void) {
    static char buffer[256];
    if (setvbuf(stdout, buffer, _IOFBF, sizeof buffer)) return 1;

    puts("stdout: buffered");
    fputs("stderr: before flush\n", stderr);
    fflush(stdout); // Move this up one line to change the order.
    fputs("stderr: after flush\n", stderr);
}`,
);

add(
  "cpp",
  "I/O",
  "Buffered streams",
  null,
  String.raw`#include <iostream>
#include <sstream>

int main() {
    // Build the message in memory before sending it to stdout.
    std::ostringstream buffer;
    buffer << "stdout: buffered\n";
    std::cerr << "stderr: before flush\n";
    std::cout << buffer.str() << std::flush;
    std::cerr << "stderr: after flush\n";
}`,
);

add(
  "zig",
  "I/O",
  "Word count",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !void {
    var buffer: [256]u8 = undefined;
    var stdin = std.Io.File.stdin().readerStreaming(init.io, &buffer);
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    try stdout.interface.writeAll("Enter a line: ");

    // The line may be longer than the reader's buffer.
    var line = std.Io.Writer.Allocating.init(init.gpa);
    defer line.deinit();
    _ = try stdin.interface.streamDelimiterEnding(&line.writer, '\n');
    var words = std.mem.tokenizeAny(u8, line.written(), " \t\r");
    var count: usize = 0;
    while (words.next() != null) count += 1;
    try stdout.interface.print("Words = {d}\n", .{count});
}`,
);

add(
  "c",
  "I/O",
  "Word count",
  null,
  String.raw`#include <stdio.h>
#include <stdlib.h>
#include <string.h>

int main(void) {
    char *line = NULL;
    size_t size = 0;
    printf("Enter a line: ");
    fflush(stdout);
    if (getline(&line, &size, stdin) >= 0) {
        const char *spaces = " \t\r\n";
        size_t count = 0;
        for (char *word = strtok(line, spaces); word; word = strtok(NULL, spaces))
            ++count;
        printf("Words = %zu\n", count);
    }
    free(line);
}`,
);

add(
  "cpp",
  "I/O",
  "Word count",
  null,
  String.raw`#include <iostream>
#include <sstream>
#include <string>

int main() {
    std::cout << "Enter a line: ";
    std::string line, word;
    if (!std::getline(std::cin, line)) return 0;

    std::istringstream words(line);
    int count = 0;
    while (words >> word) ++count;
    std::cout << "Words = " << count << '\n';
}`,
);

add(
  "zig",
  "Tasks",
  "Io.async",
  null,
  String.raw`const std = @import("std");

fn square(n: u32) u32 {
    return n * n;
}

pub fn main(init: std.process.Init) !void {
    const io = init.io;
    var first = io.async(square, .{3}); // May run inline.
    const second = square(4);
    var stdout = std.Io.File.stdout().writer(io, &.{});
    const total = first.await(io) + second;
    try stdout.interface.print("3 squared + 4 squared = {d}\n", .{total});
}`,
);

add(
  "c",
  "Tasks",
  "Thread result",
  threaded,
  String.raw`#include <stdio.h>
#include <threads.h>

static int square(void *arg) {
    const int n = *(const int *)arg;
    return n * n;
}

int main(void) {
    int a = 3, b = 4;
    thrd_t worker;
    if (thrd_create(&worker, square, &a) != thrd_success) return 1;
    const int second = square(&b);
    int first;
    if (thrd_join(worker, &first) != thrd_success) return 1;
    printf("3 squared + 4 squared = %d\n", first + second);
}`,
);

add(
  "cpp",
  "Tasks",
  "std::async",
  threaded,
  String.raw`#include <future>
#include <iostream>

int main() {
    auto square = [](int n) { return n * n; };
    auto first = std::async(std::launch::async, square, 3);
    int second = square(4);
    std::cout << "3 squared + 4 squared = " << first.get() + second << '\n';
}`,
);

add(
  "zig",
  "Tasks",
  "Io.concurrent",
  threaded,
  String.raw`const std = @import("std");

fn sum(numbers: []const u32) u32 {
    var total: u32 = 0;
    for (numbers) |n| total += n;
    return total;
}

pub fn main(init: std.process.Init) !void {
    const values = [_]u32{ 1, 2, 3, 4, 5, 6 };
    var left = try init.io.concurrent(sum, .{values[0..3]});
    const right = sum(values[3..]);
    const total = left.await(init.io) + right;

    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    try stdout.interface.print("Sum = {d}\n", .{total});
}`,
);

add(
  "c",
  "Tasks",
  "Parallel sum",
  threaded,
  String.raw`#include <stdio.h>
#include <threads.h>

static int sum_three(void *arg) {
    const int *values = arg;
    return values[0] + values[1] + values[2];
}

int main(void) {
    int values[] = {1, 2, 3, 4, 5, 6};
    thrd_t worker;
    if (thrd_create(&worker, sum_three, values) != thrd_success) return 1;
    const int right = sum_three(values + 3);
    int left;
    if (thrd_join(worker, &left) != thrd_success) return 1;
    printf("Sum = %d\n", left + right);
}`,
);

add(
  "cpp",
  "Tasks",
  "Parallel sum",
  threaded,
  String.raw`#include <iostream>
#include <numeric>
#include <thread>

int main() {
    const int values[] = {1, 2, 3, 4, 5, 6};
    int left = 0;
    std::thread worker([&] {
        left = std::accumulate(values, values + 3, 0);
    });
    const int right = std::accumulate(values + 3, values + 6, 0);
    worker.join();
    std::cout << "Sum = " << left + right << '\n';
}`,
);

add(
  "zig",
  "Tasks",
  "Cancel a task",
  threaded,
  String.raw`const std = @import("std");

fn work(io: std.Io) !void {
    // Canceling the sleep returns error.Canceled and runs any defers.
    try std.Io.sleep(io, .fromSeconds(60), .awake);
}

pub fn main(init: std.process.Init) !void {
    const io = init.io;
    var task = try io.concurrent(work, .{io});
    try std.Io.sleep(io, .fromMilliseconds(20), .awake);
    task.cancel(io) catch |err| {
        if (err != error.Canceled) return err;
        std.debug.print("Canceled\n", .{});
        return;
    };
    return error.ExpectedCanceled;
}`,
);

add(
  "c",
  "Tasks",
  "Cancel a task",
  threaded,
  String.raw`#include <pthread.h>
#include <stdio.h>
#include <unistd.h>

static void *work(void *unused) {
    (void)unused;
    // A pending cancellation takes effect at a cancellation point.
    for (;;) sleep(1);
}

int main(void) {
    pthread_t child;
    if (pthread_create(&child, NULL, work, NULL)) return 1;
    if (pthread_cancel(child)) return 2;
    void *result;
    if (pthread_join(child, &result) || result != PTHREAD_CANCELED) return 3;
    puts("Canceled");
}`,
);

add(
  "cpp",
  "Tasks",
  "Cancel a task",
  threaded,
  String.raw`#include <cstdio>
#include <thread>

int main() {
    // C++20 and later. The worker can finish its own cleanup.
    std::jthread child([](std::stop_token stop) {
        while (!stop.stop_requested()) std::this_thread::yield();
    });
    child.request_stop();
    child.join();
    std::puts("Canceled");
}`,
);

add(
  "zig",
  "Tasks",
  "Io.Queue",
  threaded,
  String.raw`const std = @import("std");
const Queue = std.Io.Queue(u8);
const greeting = "Hello!";

fn send(io: std.Io, queue: *Queue) !void {
    defer queue.close(io);
    try queue.putAll(io, greeting);
}

pub fn main(init: std.process.Init) !void {
    const io = init.io;
    var slot: [1]u8 = undefined; // Only one byte fits at a time.
    var queue = Queue.init(&slot);
    var sender = try io.concurrent(send, .{ io, &queue });

    var message: [greeting.len]u8 = undefined;
    const n = try queue.get(io, &message, message.len);
    try sender.await(io);
    var stdout = std.Io.File.stdout().writer(io, &.{});
    try stdout.interface.print("{s}\n", .{message[0..n]});
}`,
);

add(
  "c",
  "Tasks",
  "Thread message",
  threaded,
  String.raw`#include <pthread.h>
#include <stdio.h>

static void *send_message(void *unused) {
    (void)unused;
    // The string must outlive the sender.
    static char greeting[] = "Hello!";
    return greeting;
}

int main(void) {
    pthread_t sender;
    if (pthread_create(&sender, NULL, send_message, NULL)) return 1;
    void *message;
    if (pthread_join(sender, &message)) return 1;
    puts(message);
}`,
);

add(
  "cpp",
  "Tasks",
  "std::promise",
  threaded,
  String.raw`#include <future>
#include <iostream>
#include <string>
#include <thread>

int main() {
    std::promise<std::string> sender;
    auto message = sender.get_future();
    std::thread worker([&sender] { sender.set_value("Hello!"); });
    std::cout << message.get() << '\n';
    worker.join();
}`,
);

add(
  "zig",
  "Tasks",
  "Print once",
  null,
  String.raw`const std = @import("std");

var announced = std.atomic.Value(bool).init(false);

fn announce(out: *std.Io.Writer) !void {
    // Only the first caller sees the old value false.
    if (!announced.swap(true, .monotonic))
        try out.writeAll("Starting up\n");
}

pub fn main(init: std.process.Init) !void {
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    const out = &stdout.interface;
    try announce(out);
    try announce(out);
    try out.writeAll("Ready\n");
}`,
);

add(
  "c",
  "Tasks",
  "call_once",
  null,
  String.raw`#include <stdio.h>
#include <threads.h>

static once_flag flag = ONCE_FLAG_INIT;

static void start(void) {
    puts("Starting up");
}

int main(void) {
    call_once(&flag, start);
    call_once(&flag, start); // Already initialized.
    puts("Ready");
}`,
);

add(
  "cpp",
  "Tasks",
  "std::call_once",
  null,
  String.raw`#include <iostream>
#include <mutex>

int main() {
    std::once_flag flag;
    auto start = [] { std::cout << "Starting up\n"; };
    std::call_once(flag, start);
    std::call_once(flag, start); // Already initialized.
    std::cout << "Ready\n";
}`,
);

add(
  "zig",
  "Algorithms",
  "Euclid's GCD",
  null,
  String.raw`const std = @import("std");

fn gcd(a: u32, b: u32) u32 {
    if (b == 0) return a;
    return gcd(b, a % b);
}

pub fn main(init: std.process.Init) !void {
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    try stdout.interface.print("GCD = {d}\n", .{gcd(48, 18)});
}`,
);

add(
  "c",
  "Algorithms",
  "Euclid's GCD",
  null,
  String.raw`#include <stdio.h>

static unsigned gcd(unsigned a, unsigned b) {
    while (b != 0) {
        unsigned remainder = a % b;
        a = b;
        b = remainder;
    }
    return a;
}

int main(void) {
    printf("GCD = %u\n", gcd(48, 18));
}`,
);

add(
  "cpp",
  "Algorithms",
  "std::gcd",
  null,
  String.raw`#include <iostream>
#include <numeric>

int main() {
    std::cout << "GCD = " << std::gcd(48, 18) << '\n';
}`,
);

add(
  "zig",
  "Algorithms",
  "Binary search",
  null,
  String.raw`const std = @import("std");

fn compare(key: u32, value: u32) std.math.Order {
    return std.math.order(key, value);
}

pub fn main(init: std.process.Init) !void {
    const sorted = [_]u32{ 2, 3, 5, 8, 13, 21 };
    const key: u32 = 13;
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    if (std.sort.binarySearch(u32, &sorted, key, compare)) |i| {
        try stdout.interface.print("Found {d}\n", .{sorted[i]});
    } else {
        try stdout.interface.writeAll("Not found\n");
    }
}`,
);

add(
  "c",
  "Algorithms",
  "Binary search",
  null,
  String.raw`#include <stdio.h>
#include <stdlib.h>

static int compare(const void *a, const void *b) {
    const int x = *(const int *)a;
    const int y = *(const int *)b;
    return (x > y) - (x < y);
}

int main(void) {
    const int sorted[] = {2, 3, 5, 8, 13, 21};
    const int key = 13;
    const size_t count = sizeof sorted / sizeof sorted[0];
    const int *hit = bsearch(&key, sorted, count, sizeof key, compare);
    if (hit) printf("Found %d\n", *hit);
    else puts("Not found");
}`,
);

add(
  "cpp",
  "Algorithms",
  "Binary search",
  null,
  String.raw`#include <algorithm>
#include <array>
#include <iostream>

int main() {
    const std::array sorted{2, 3, 5, 8, 13, 21};
    int key = 13;
    if (std::ranges::binary_search(sorted, key))
        std::cout << "Found " << key << '\n';
    else
        std::cout << "Not found\n";
}`,
);

add(
  "cpp",
  "Algorithms",
  "Rainfall chart",
  null,
  String.raw`// Use Find to highlight the five numbered headings in the code overview.
// There is one deliberate narrowing conversion in part 4.
#include <array>
#include <iostream>

namespace {

// Section 1. Monthly rainfall in millimetres
struct Month {
    const char* name;
    unsigned rain;
};

constexpr std::array<Month, 12> year{{
    {"Jan", 15}, {"Feb", 20}, {"Mar", 25},
    {"Apr", 35}, {"May", 50}, {"Jun", 30},
    {"Jul", 10}, {"Aug",  5}, {"Sep", 15},
    {"Oct", 40}, {"Nov", 30}, {"Dec", 25}
}};

// Section 2. Draw one bar per month
void printBar(unsigned rain) {
    constexpr unsigned scale = 5;
    for (unsigned i = 0; i < rain / scale; ++i) {
        std::cout << '#';
    }
    std::cout << '\n';
}

void printChart() {
    std::cout << "Monthly rainfall (each # is 5 mm)\n";
    for (const Month& month : year) {
        std::cout << month.name << "  " << month.rain << " mm\t";
        printBar(month.rain);
    }
}

// Section 3. Total and wettest month
unsigned totalRain() {
    unsigned total = 0;
    for (const Month& month : year) {
        total += month.rain;
    }
    return total;
}

const Month& wettestMonth() {
    const Month* best = &year.front();
    for (const Month& month : year) {
        if (month.rain > best->rain) {
            best = &month;
        }
    }
    return *best;
}

// Section 4. A byte is too small for the annual total
void saveTotal(unsigned total) {
    // Change unsigned char to unsigned and run again.
    unsigned char stored = total;
    std::cout << "Stored value: " << static_cast<unsigned>(stored) << " mm\n";
}

} // namespace

// Section 5. Print the report
int main() {
    printChart();

    const unsigned total = totalRain();
    const Month& peak = wettestMonth();
    std::cout << "\nWettest month: " << peak.name << " (" << peak.rain << " mm)\n";
    std::cout << "Annual total: " << total << " mm\n";
    saveTotal(total);
}`,
);

add(
  "c",
  "Data structures",
  "Linked list",
  null,
  String.raw`#include <stdio.h>

struct Node {
    const char *color;
    const struct Node *next;
};

int main(void) {
    const struct Node blue = {"blue", NULL};
    const struct Node green = {"green", &blue};
    const struct Node red = {"red", &green};

    for (const struct Node *p = &red; p; p = p->next)
        puts(p->color);
}`,
);

add(
  "zig",
  "Data structures",
  "Linked list",
  null,
  String.raw`const std = @import("std");

const Node = struct {
    color: []const u8,
    next: ?*const Node = null,
};

pub fn main(init: std.process.Init) !void {
    const blue: Node = .{ .color = "blue" };
    const green: Node = .{ .color = "green", .next = &blue };
    const red: Node = .{ .color = "red", .next = &green };

    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    var current: ?*const Node = &red;
    while (current) |node| : (current = node.next) {
        try stdout.interface.print("{s}\n", .{node.color});
    }
}`,
);

add(
  "cpp",
  "Data structures",
  "Linked list",
  null,
  String.raw`#include <forward_list>
#include <iostream>
#include <string>

int main() {
    const std::forward_list<std::string> colors = {"red", "green", "blue"};
    for (const auto& color : colors)
        std::cout << color << '\n';
}`,
);

add(
  "zig",
  "Data structures",
  "FIFO queue",
  null,
  String.raw`const std = @import("std");

pub fn main(init: std.process.Init) !void {
    var slots: [3][]const u8 = undefined;
    var colors = std.Deque([]const u8).initBuffer(&slots);
    try colors.pushBackBounded("red");
    try colors.pushBackBounded("green");
    try colors.pushBackBounded("blue");

    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    while (colors.popFront()) |color| {
        try stdout.interface.print("{s}\n", .{color});
    }
}`,
);

add(
  "c",
  "Data structures",
  "FIFO queue",
  null,
  String.raw`#include <stdio.h>

int main(void) {
    // A fixed queue for three entries, each used once.
    const char *colors[3];
    size_t front = 0, back = 0;
    colors[back++] = "red";
    colors[back++] = "green";
    colors[back++] = "blue";

    while (front < back)
        puts(colors[front++]);
}`,
);

add(
  "cpp",
  "Data structures",
  "FIFO queue",
  null,
  String.raw`#include <iostream>
#include <queue>
#include <string>

int main() {
    std::queue<std::string> colors;
    colors.push("red");
    colors.push("green");
    colors.push("blue");

    while (!colors.empty()) {
        std::cout << colors.front() << '\n';
        colors.pop();
    }
}`,
);

// Try the toolbar interrupt before the timer expires. The handler shares
// a flag with main, so these examples use atomic loads and stores.
add(
  "c",
  "I/O",
  "Catch a signal",
  null,
  String.raw`#include <signal.h>
#include <stdatomic.h>
#include <stdio.h>
#include <unistd.h>

static atomic_int caught;

static void receive(int sig) {
    atomic_store(&caught, sig);
}

int main(void) {
    signal(SIGINT, receive);
    signal(SIGALRM, receive);
    puts("Press Interrupt or wait for the alarm.");
    fflush(stdout);

#ifdef _REENTRANT
    alarm(5);
    while (!atomic_load(&caught)) usleep(10000);
#else
    raise(SIGINT);
#endif
    printf("Caught signal %d\n", atomic_load(&caught));
    return 0;
}
`,
);

add(
  "cpp",
  "I/O",
  "Catch a signal",
  null,
  String.raw`#include <atomic>
#include <chrono>
#include <csignal>
#include <iostream>
#include <thread>
#include <unistd.h>

static std::atomic<int> caught{0};

static void receive(int sig) {
    caught.store(sig);
}

int main() {
    std::signal(SIGINT, receive);
    std::signal(SIGALRM, receive);
    std::cout << "Press Interrupt or wait for the alarm." << std::endl;

#ifdef _REENTRANT
    alarm(5);
    while (!caught.load())
        std::this_thread::sleep_for(std::chrono::milliseconds(10));
#else
    std::raise(SIGINT);
#endif
    std::cout << "Caught signal " << caught.load() << '\n';
}
`,
);

add(
  "zig",
  "I/O",
  "Catch a signal",
  null,
  String.raw`const std = @import("std");
const posix = std.posix;

var caught = std.atomic.Value(i32).init(0);

fn receive(sig: posix.SIG) callconv(.c) void {
    caught.store(@intFromEnum(sig), .seq_cst);
}

pub fn main(init: std.process.Init) !void {
    const action = posix.Sigaction{ .handler = .{ .handler = receive } };
    posix.sigaction(.INT, &action, null);
    posix.sigaction(.ALRM, &action, null);
    std.debug.print("Press Interrupt or wait for the alarm.\n", .{});

    if (@import("builtin").single_threaded) {
        try posix.raise(.INT);
    } else {
        _ = posix.alarm(5);
        while (caught.load(.seq_cst) == 0)
            try std.Io.sleep(init.io, .fromMilliseconds(10), .awake);
    }
    std.debug.print("Caught signal {d}\n", .{caught.load(.seq_cst)});
}
`,
);

add(
  "zig",
  "Threads",
  "CPU count",
  threaded,
  String.raw`const std = @import("std");

fn work(result: *usize, index: usize) void {
    result.* = index + 1; // Each worker owns a different slot.
}

pub fn main(init: std.process.Init) !void {
    const n = try std.Thread.getCpuCount();
    const workers = try init.gpa.alloc(std.Thread, n);
    defer init.gpa.free(workers);
    const results = try init.gpa.alloc(usize, n);
    defer init.gpa.free(results);

    var started: usize = 0;
    {
        // Join even if a later spawn fails.
        defer for (workers[0..started]) |t| t.join();
        for (workers, 0..) |*t, i| {
            t.* = try std.Thread.spawn(.{}, work, .{ &results[i], i });
            started += 1;
        }
    }

    var sum: usize = 0;
    for (results) |value| sum += value;
    var stdout = std.Io.File.stdout().writer(init.io, &.{});
    try stdout.interface.print("CPUs = {d}\nThreads = {d}\nSum = {d}\n", .{ n, started, sum });
}`,
);

add(
  "c",
  "Threads",
  "CPU count",
  threaded,
  String.raw`#include <stdio.h>
#include <stdlib.h>
#include <threads.h>
#include <unistd.h>

struct Job {
    thrd_t thread;
    int index;
};

static int work(void *arg) {
    const struct Job *job = arg;
    return job->index + 1;
}

int main(void) {
    const long n = sysconf(_SC_NPROCESSORS_ONLN);
    if (n < 1) return 1;
    struct Job *jobs = calloc((size_t)n, sizeof *jobs);
    if (!jobs) return 1;

    int started = 0;
    for (; started < n; ++started) {
        jobs[started].index = started;
        if (thrd_create(&jobs[started].thread, work, &jobs[started]) != thrd_success) break;
    }

    int sum = 0;
    for (int i = 0; i < started; ++i) {
        int value;
        if (thrd_join(jobs[i].thread, &value) != thrd_success) return 1;
        sum += value;
    }
    printf("CPUs = %ld\nThreads = %d\nSum = %d\n", n, started, sum);
    free(jobs);
    return started != n;
}`,
);

add(
  "c",
  "Threads",
  "CPU count (pthreads)",
  threaded,
  String.raw`#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/sysinfo.h>

struct Job {
    pthread_t thread;
    int value;
};

static void *work(void *arg) {
    struct Job *job = arg;
    job->value += 1;
    return NULL;
}

int main(void) {
    const int n = get_nprocs();
    if (n < 1) return 1;
    struct Job *jobs = calloc((size_t)n, sizeof *jobs);
    if (!jobs) return 1;

    int started = 0;
    for (; started < n; ++started) {
        jobs[started].value = started;
        if (pthread_create(&jobs[started].thread, NULL, work, &jobs[started])) break;
    }

    int sum = 0;
    for (int i = 0; i < started; ++i) {
        if (pthread_join(jobs[i].thread, NULL)) return 1;
        sum += jobs[i].value;
    }
    printf("CPUs = %d\nThreads = %d\nSum = %d\n", n, started, sum);
    free(jobs);
    return started != n;
}`,
);

add(
  "cpp",
  "Threads",
  "CPU count",
  threaded,
  String.raw`#include <iostream>
#include <numeric>
#include <system_error>
#include <thread>
#include <vector>

int main() {
    const unsigned n = std::thread::hardware_concurrency();
    std::vector<unsigned> results(n);
    std::vector<std::thread> workers;
    workers.reserve(n);

    try {
        for (unsigned i = 0; i < n; ++i) {
            // Copy i into each thread. Write only to that thread's slot.
            workers.emplace_back([&results, i] { results[i] = i + 1; });
        }
    } catch (const std::system_error& error) {
        std::cerr << error.what() << '\n';
    }
    for (auto& worker : workers) worker.join();

    const unsigned sum = std::accumulate(results.begin(), results.end(), 0u);
    std::cout << "CPUs = " << n << "\nThreads = " << workers.size()
              << "\nSum = " << sum << '\n';
    return workers.size() != n;
}`,
);

add(
  "cpp",
  "Threads",
  "CPU count (jthread)",
  threaded,
  String.raw`// C++20 and later
#include <iostream>
#include <numeric>
#include <thread>
#include <vector>

int main() {
    const unsigned n = std::thread::hardware_concurrency();
    std::vector<unsigned> results(n);
    {
        std::vector<std::jthread> workers;
        for (unsigned i = 0; i < n; ++i)
            workers.emplace_back([&results, i] { results[i] = i + 1; });
        std::cout << "CPUs = " << n << "\nThreads = " << workers.size() << '\n';
    } // The jthread destructors join all workers here.

    std::cout << "Sum = " << std::accumulate(results.begin(), results.end(), 0u) << '\n';
}`,
);

add(
  "zig",
  "Threads",
  "Debug two workers",
  threaded,
  String.raw`// Press F9 on both marked statements, then click Debug. Compare T1 and T2.
// Expand packet.header, packet.samples and window. Step into twice with F7.
const std = @import("std");

const Header = extern struct {
    tag: u8, // Three bytes of padding before sequence.
    sequence: u32,
};
const Packet = extern struct {
    header: Header,
    samples: [5]i32,
};

var gate: std.Io.Mutex = .init;
var total: i32 = 0;
threadlocal var last_input: i32 = 0; // Each worker has its own copy.

noinline fn twice(value: i32) i32 {
    const doubled = value * 2;
    return doubled;
}

fn worker(io: std.Io, id: u8) void {
    const base: i32 = @as(i32, id) * 10;
    var packet = Packet{
        .header = .{ .tag = id, .sequence = 100 + @as(u32, id) },
        .samples = .{ 0, base + 1, base + 2, base + 3, 0 },
    };
    const window: []i32 = packet.samples[1..4];
    var middle: i32 = undefined;
    const destination = &middle;
    destination.* = window[1]; // Step over the pointer write to clear the amber ring.
    last_input = middle;
    middle = twice(middle); // BREAK 1. Compare 12 and 22.
    window[1] = middle; // Watch packet.samples[2] change too.

    var subtotal: i32 = 0;
    for (window) |sample| subtotal += sample;

    gate.lockUncancelable(io);
    defer gate.unlock(io);
    const before = total;
    total = before + subtotal; // BREAK 2. Continue the owner to release the lock.
}

pub fn main(init: std.process.Init) !void {
    {
        const first = try std.Thread.spawn(.{}, worker, .{ init.io, 1 });
        defer first.join();
        const second = try std.Thread.spawn(.{}, worker, .{ init.io, 2 });
        defer second.join();
    }
    std.debug.print("Total = {d}\n", .{total}); // 48 + 88
}`,
);

add(
  "c",
  "Threads",
  "Debug two workers",
  threaded,
  String.raw`// Press F9 on both marked statements, then click Debug. Compare T1 and T2.
// Expand packet.header, packet.samples and window. Step into twice with F7.
#include <pthread.h>
#include <stdio.h>

struct Header {
    unsigned char tag; // Three bytes of padding before sequence.
    unsigned int sequence;
};
struct Packet {
    struct Header header;
    int samples[5];
};
struct Window {
    int *ptr;
    size_t len;
};

static pthread_mutex_t gate = PTHREAD_MUTEX_INITIALIZER;
static int total;
static _Thread_local int last_input; // Each worker has its own copy.

static int twice(int value) {
    int doubled = value * 2;
    return doubled;
}

static void *worker(void *arg) {
    int id = *(int *)arg;
    int base = id * 10;
    struct Packet packet = {
        .header = {(unsigned char)id, 100u + id},
        .samples = {0, base + 1, base + 2, base + 3, 0},
    };
    struct Window window = {&packet.samples[1], 3};
    int middle;
    int *destination = &middle;
    *destination = window.ptr[1]; // Step over the pointer write to clear the amber ring.
    last_input = middle;
    middle = twice(middle); // BREAK 1. Compare 12 and 22.
    window.ptr[1] = middle; // Watch packet.samples[2] change too.

    int subtotal = 0;
    for (size_t i = 0; i < window.len; ++i) subtotal += window.ptr[i];

    pthread_mutex_lock(&gate);
    int before = total;
    total = before + subtotal; // BREAK 2. Continue the owner to release the lock.
    pthread_mutex_unlock(&gate);
    return NULL;
}

int main(void) {
    int ids[] = {1, 2};
    pthread_t first, second;
    if (pthread_create(&first, NULL, worker, &ids[0])) return 1;
    if (pthread_create(&second, NULL, worker, &ids[1])) {
        pthread_join(first, NULL);
        return 1;
    }
    pthread_join(first, NULL);
    pthread_join(second, NULL);
    printf("Total = %d\n", total); // 48 + 88
}`,
);

add(
  "cpp",
  "Threads",
  "Debug two workers",
  threaded,
  String.raw`// Press F9 on both marked statements, then click Debug. Compare T1 and T2.
// Expand packet.header, packet.samples and window. Step into twice with F7.
#include <cstdio>
#include <mutex>
#include <thread>
#if __cplusplus >= 202002L
#include <span>
#endif

struct Header {
    unsigned char tag; // Three bytes of padding before sequence.
    unsigned int sequence;
};
struct Packet {
    Header header;
    int samples[5];
};

std::mutex gate;
int total = 0;
thread_local int last_input = 0; // Each worker has its own copy.

int twice(int value) {
    int doubled = value * 2;
    return doubled;
}

void worker(int id) {
    int base = id * 10;
    Packet packet = {
        {static_cast<unsigned char>(id), 100u + id},
        {0, base + 1, base + 2, base + 3, 0},
    };
#if __cplusplus >= 202002L
    std::span<int> window(&packet.samples[1], 3);
#else
    int *window = &packet.samples[1];
#endif
    int middle;
    int *destination = &middle;
    *destination = window[1]; // Step over the pointer write to clear the amber ring.
    last_input = middle;
    middle = twice(middle); // BREAK 1. Compare 12 and 22.
    window[1] = middle; // Watch packet.samples[2] change too.

    int subtotal = window[0] + window[1] + window[2];
    std::lock_guard<std::mutex> lock(gate);
    int before = total;
    total = before + subtotal; // BREAK 2. Continue the owner to release the lock.
}

int main() {
    std::thread first(worker, 1);
    try {
        std::thread second(worker, 2);
        second.join();
    } catch (...) {
        first.join();
        throw;
    }
    first.join();
    std::printf("Total = %d\n", total); // 48 + 88
}`,
);

const watchGuide = `// Press F9 on the print line marked ARM HERE, then click Debug.
// In T1, right-click inbox. Choose a mode and Continue after each stop.
// "Rearm on T1 only" gives 8 data stops. T2 writes T1's inbox twice per round.
// "Rearm on all threads" gives 17. T1's writes to T2's inbox also count.
// Both totals include new inboxes being initialized to zero.
`;

add(
  "zig",
  "Threads",
  "Watch peer writes",
  threaded,
  watchGuide +
    String.raw`const std = @import("std");

var gate: std.Io.Mutex = .init;
var changed: std.Io.Condition = .init;
var turn: usize = 0;
var slots: [2]?*usize = .{ null, null };

fn waitTurn(io: std.Io, id: usize) void {
    while (turn != id) changed.waitUncancelable(io, &gate);
}

fn passTurn(io: std.Io, next: usize) void {
    turn = next;
    changed.signal(io);
}

fn worker(io: std.Io, id: usize) void {
    gate.lockUncancelable(io);
    defer gate.unlock(io);
    if (turn == 0) return; // The second worker failed to start.
    const other = 3 - id;

    for (1..4) |round| {
        waitTurn(io, id);
        var inbox: usize = 0;
        if (id == 1 and round == 1) {
            std.debug.print("Pointer exchange\n", .{}); // ARM HERE
        }
        slots[id - 1] = &inbox;
        if (id == 1) {
            passTurn(io, other);
            waitTurn(io, id); // T2 publishes its pointer and writes first.
        }

        const peer = slots[other - 1].?;
        const sent = id * 100 + round;
        peer.* = sent; // First write
        peer.* = sent; // Same value

        if (id == 2) {
            passTurn(io, other);
            waitTurn(io, id); // Keep inbox alive until T1 finishes writing.
        }
        std.debug.print("Round {d}: T{d} received {d}\n", .{ round, id, inbox });
        slots[id - 1] = null;
        passTurn(io, other);
    }
}

pub fn main(init: std.process.Init) !void {
    const io = init.io;
    // Keep both workers at the gate until both spawns succeed.
    gate.lockUncancelable(io);
    const first = std.Thread.spawn(.{}, worker, .{ io, 1 }) catch |err| {
        gate.unlock(io);
        return err;
    };
    const second = std.Thread.spawn(.{}, worker, .{ io, 2 }) catch |err| {
        gate.unlock(io);
        first.join();
        return err;
    };
    turn = 1;
    gate.unlock(io);
    first.join();
    second.join();
}`,
);

add(
  "c",
  "Threads",
  "Watch peer writes",
  threaded,
  watchGuide +
    String.raw`#include <pthread.h>
#include <stdio.h>

static pthread_mutex_t gate = PTHREAD_MUTEX_INITIALIZER;
static pthread_cond_t changed = PTHREAD_COND_INITIALIZER;
static int turn;
static int *slots[2];

static void wait_turn(int id) {
    while (turn != id) pthread_cond_wait(&changed, &gate);
}

static void pass_turn(int next) {
    turn = next;
    pthread_cond_signal(&changed);
}

static void *worker(void *arg) {
    int id = *(int *)arg;
    int other = 3 - id;
    pthread_mutex_lock(&gate);
    if (turn == 0) { // The second worker failed to start.
        pthread_mutex_unlock(&gate);
        return NULL;
    }

    for (int round = 1; round <= 3; ++round) {
        wait_turn(id);
        int inbox = 0;
        if (id == 1 && round == 1) {
            puts("Pointer exchange"); // ARM HERE
        }
        slots[id - 1] = &inbox;
        if (id == 1) {
            pass_turn(other);
            wait_turn(id); // T2 publishes its pointer and writes first.
        }

        int *peer = slots[other - 1];
        int sent = id * 100 + round;
        *peer = sent; // First write
        *peer = sent; // Same value

        if (id == 2) {
            pass_turn(other);
            wait_turn(id); // Keep inbox alive until T1 finishes writing.
        }
        printf("Round %d: T%d received %d\n", round, id, inbox);
        slots[id - 1] = NULL;
        pass_turn(other);
    }
    pthread_mutex_unlock(&gate);
    return NULL;
}

int main(void) {
    int ids[] = {1, 2};
    pthread_t first, second;
    // Keep both workers at the gate until both spawns succeed.
    pthread_mutex_lock(&gate);
    if (pthread_create(&first, NULL, worker, &ids[0])) {
        pthread_mutex_unlock(&gate);
        return 1;
    }
    if (pthread_create(&second, NULL, worker, &ids[1])) {
        pthread_mutex_unlock(&gate);
        pthread_join(first, NULL);
        return 1;
    }
    turn = 1;
    pthread_mutex_unlock(&gate);
    pthread_join(first, NULL);
    pthread_join(second, NULL);
}`,
);

add(
  "cpp",
  "Threads",
  "Watch peer writes",
  threaded,
  watchGuide +
    String.raw`#include <condition_variable>
#include <cstdio>
#include <mutex>
#include <thread>

std::mutex gate;
std::condition_variable changed;
int turn = 0;
int *slots[2] = {};

void pass_turn(int next) {
    turn = next;
    changed.notify_one();
}

void worker(int id) {
    std::unique_lock<std::mutex> lock(gate);
    if (turn == 0) return; // The second worker failed to start.
    const int other = 3 - id;
    auto wait_turn = [&] { changed.wait(lock, [&] { return turn == id; }); };

    for (int round = 1; round <= 3; ++round) {
        wait_turn();
        int inbox = 0;
        if (id == 1 && round == 1) {
            std::puts("Pointer exchange"); // ARM HERE
        }
        slots[id - 1] = &inbox;
        if (id == 1) {
            pass_turn(other);
            wait_turn(); // T2 publishes its pointer and writes first.
        }

        int *peer = slots[other - 1];
        int sent = id * 100 + round;
        *peer = sent; // First write
        *peer = sent; // Same value

        if (id == 2) {
            pass_turn(other);
            wait_turn(); // Keep inbox alive until T1 finishes writing.
        }
        std::printf("Round %d: T%d received %d\n", round, id, inbox);
        slots[id - 1] = nullptr;
        pass_turn(other);
    }
}

int main() {
    // Keep both workers at the gate until both spawns succeed.
    std::unique_lock<std::mutex> start(gate);
    std::thread first(worker, 1);
    std::thread second;
    try {
        second = std::thread(worker, 2);
    } catch (...) {
        start.unlock();
        first.join();
        throw;
    }
    turn = 1;
    start.unlock();
    first.join();
    second.join();
}`,
);

const threadCase = (lang, name, options, source) =>
  add(lang, "Concurrency", name, options, source);

add(
  "zig",
  "Threads",
  "Shared counter",
  threaded,
  `const std = @import("std");

var total = std.atomic.Value(u32).init(0);

fn count() void {
    for (0..10000) |_| _ = total.fetchAdd(1, .monotonic);
}

pub fn main() !void {
    const a = try std.Thread.spawn(.{}, count, .{});
    const b = try std.Thread.spawn(.{}, count, .{});
    a.join();
    b.join();
    std.debug.print("Total = {d}\\n", .{total.load(.seq_cst)});
}
`,
);

threadCase(
  "zig",
  "Deadlock",
  failure,
  `const std = @import("std");

var mutex: std.Io.Mutex = .init;

fn work(io: std.Io) void {
    mutex.lockUncancelable(io);
    mutex.unlock(io);
}

pub fn main(init: std.process.Init) !void {
    try mutex.lock(init.io);
    const worker = try std.Thread.spawn(.{}, work, .{init.io});
    worker.join();
    mutex.unlock(init.io); // Move this above join to fix the deadlock.
}
`,
);

add(
  "c",
  "Threads",
  "Shared counter",
  threaded,
  `#include <pthread.h>
#include <stdatomic.h>
#include <stdio.h>

static atomic_int total;

static void *count(void *arg) {
    for (int i = 0; i < 10000; ++i) atomic_fetch_add(&total, 1);
    return arg;
}

int main(void) {
    pthread_t a, b;
    if (pthread_create(&a, NULL, count, NULL)) return 1;
    if (pthread_create(&b, NULL, count, NULL)) return 1;
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("Total = %d\\n", atomic_load(&total));
}
`,
);

threadCase(
  "c",
  "Deadlock",
  failure,
  `#include <pthread.h>

static pthread_mutex_t mutex = PTHREAD_MUTEX_INITIALIZER;

static void *work(void *arg) {
    pthread_mutex_lock(&mutex);
    pthread_mutex_unlock(&mutex);
    return arg;
}

int main(void) {
    pthread_t worker;
    pthread_mutex_lock(&mutex);
    if (pthread_create(&worker, NULL, work, NULL)) return 1;
    pthread_join(worker, NULL);
    pthread_mutex_unlock(&mutex); // Move this above join to fix the deadlock.
}
`,
);

add(
  "cpp",
  "Threads",
  "Shared counter",
  threaded,
  `#include <atomic>
#include <cstdio>
#include <thread>

static std::atomic<int> total{0};

static void count() {
    for (int i = 0; i < 10000; ++i) ++total;
}

int main() {
    std::thread a(count), b(count);
    a.join();
    b.join();
    std::printf("Total = %d\\n", total.load());
}
`,
);

threadCase(
  "cpp",
  "Deadlock",
  failure,
  `#include <mutex>
#include <thread>

std::mutex mutex;

void work() {
    std::lock_guard lock(mutex);
}

int main() {
    std::unique_lock lock(mutex);
    std::thread worker(work);
    worker.join();
    lock.unlock(); // Move this above join to fix the deadlock.
}
`,
);

threadCase(
  "cpp",
  "Lock twice",
  failure,
  `#include <mutex>

int main() {
    std::mutex m;
    m.lock();
    m.lock(); // Only a recursive mutex allows this.
}`,
);

threadCase(
  "cpp",
  "Double unlock",
  failure,
  `#include <mutex>

int main() {
    std::mutex m;
    m.lock();
    m.unlock();
    m.unlock();
}`,
);

threadCase(
  "cpp",
  "Unlock from another thread",
  failure,
  `#include <mutex>
#include <thread>

int main() {
    std::mutex m;
    m.lock();
    std::thread worker([&] { m.unlock(); });
    worker.join();
}`,
);

threadCase(
  "cpp",
  "Two locks in reverse order",
  failure,
  `#include <atomic>
#include <mutex>
#include <thread>

std::atomic<bool> ready{false};
std::mutex a, b;

void work() {
    b.lock();
    ready = true;
    a.lock();
}

int main() {
    a.lock();
    std::thread t(work);
    while (!ready.load()) {}
    b.lock();
    t.join();
}`,
);

threadCase(
  "cpp",
  "Circular joins",
  failure,
  `#include <atomic>
#include <thread>

std::thread a, b;
std::atomic<bool> go{false};
void left() {
    while (!go.load()) {}
    b.join();
}

void right() {
    while (!go.load()) {}
    a.join();
}

int main() {
    a = std::thread(left);
    b = std::thread(right);
    go = true; // Publish both handles before joining.
    while (go.load()) {}
}`,
);

threadCase(
  "cpp",
  "Owner exits holding a lock",
  failure,
  `#include <mutex>
#include <thread>

int main() {
    std::mutex m;
    std::thread worker([&] { m.lock(); });
    worker.join();
    m.lock(); // No live thread can unlock it.
}`,
);

threadCase(
  "cpp",
  "Worker frees shared memory",
  failure,
  `#include <thread>

int main() {
    int *p = new int(42);
    std::thread worker([p] { delete p; });
    worker.join();
    *p = 0;
}`,
);

threadCase(
  "cpp",
  "Worker writes past the heap",
  failure,
  `#include <thread>

int main() {
    int *a = new int[4];
    std::thread worker([a] { a[4] = 9; });
    worker.join();
    delete[] a;
}`,
);

threadCase(
  "cpp",
  "Worker integer overflow",
  failure,
  `#include <thread>
#include <climits>

int main() {
    std::thread worker([] {
        volatile int n = INT_MAX;
        n = n + 1;
    });
    worker.join();
}`,
);

threadCase(
  "cpp",
  "Worker exception",
  failure,
  `#include <thread>
#include <stdexcept>

int main() {
    std::thread worker([] {
        throw std::runtime_error("worker failed");
    });
    worker.join();
}`,
);

threadCase(
  "cpp",
  "Data race",
  race,
  `${raceNote}

#include <thread>
#include <cstdio>

// Volatile does not make an increment atomic.
static volatile int count = 0;

static void work() {
    for (int i = 0; i < 1000; ++i) count = count + 1;
}

int main() {
    std::thread a(work), b(work);
    a.join();
    b.join();
    std::printf("Racy total = %d\\n", count);
}`,
);

threadCase(
  "cpp",
  "Recursive lock and condition (valid)",
  null,
  `#include <thread>
#include <mutex>
#include <condition_variable>
#include <cstdio>

int main() {
    std::mutex m;
    std::condition_variable cv;
    bool ready = false;
    std::unique_lock lock(m);
    std::thread t([&] {
        std::lock_guard guard(m);
        ready = true;
        cv.notify_one();
    });
    cv.wait(lock, [&] { return ready; });
    lock.unlock();
    t.join();
    std::recursive_mutex r;
    r.lock();
    r.lock();
    r.unlock();
    r.unlock();
    puts("ok");
}`,
);

threadCase(
  "zig",
  "Lock twice",
  failure,
  `const std = @import("std");

pub fn main() void {
    var m: std.Io.Mutex = .init;
    std.Io.Threaded.mutexLockUncancelable(&m);
    std.Io.Threaded.mutexLockUncancelable(&m);
}`,
);

threadCase(
  "zig",
  "Double unlock",
  failure,
  `const std = @import("std");

pub fn main() void {
    var m: std.Io.Mutex = .init;
    if (!m.tryLock()) return;
    std.Io.Threaded.mutexUnlock(&m);
    std.Io.Threaded.mutexUnlock(&m);
}`,
);

threadCase(
  "zig",
  "Unlock from another thread",
  failure,
  `const std = @import("std");
var m: std.Io.Mutex = .init;
fn work(io: std.Io) void {
    m.unlock(io);
}
pub fn main(init: std.process.Init) !void {
    try m.lock(init.io);
    const t = try std.Thread.spawn(.{}, work, .{init.io});
    t.join();
}`,
);

threadCase(
  "zig",
  "Atomic mutex ownership",
  failure,
  `const std = @import("std");
var mutex: std.atomic.Mutex = .unlocked;
fn wrong() void { mutex.unlock(); }
pub fn main() !void {
    if (!mutex.tryLock()) return error.Lock;
    const t = try std.Thread.spawn(.{}, wrong, .{});
    t.join();
}`,
);

threadCase(
  "zig",
  "Two locks in reverse order",
  failure,
  `const std = @import("std");
var a: std.Io.Mutex = .init;
var b: std.Io.Mutex = .init;
var ready = std.atomic.Value(bool).init(false);
fn work() void {
    std.Io.Threaded.mutexLockUncancelable(&b);
    ready.store(true, .seq_cst);
    std.Io.Threaded.mutexLockUncancelable(&a);
}
pub fn main() !void {
    if (!a.tryLock()) return error.Lock;
    const t = try std.Thread.spawn(.{},work,.{});
    while (!ready.load(.seq_cst)) std.atomic.spinLoopHint();
    std.Io.Threaded.mutexLockUncancelable(&b);
    t.join();
}`,
);

threadCase(
  "zig",
  "Circular joins",
  failure,
  `const std = @import("std");
var a: std.Thread = undefined;
var b: std.Thread = undefined;
var go = std.atomic.Value(bool).init(false);
fn left() void {
    while (!go.load(.seq_cst)) std.atomic.spinLoopHint();
    b.join();
}
fn right() void {
    while (!go.load(.seq_cst)) std.atomic.spinLoopHint();
    a.join();
}
pub fn main() !void {
    a = try std.Thread.spawn(.{}, left, .{});
    b = try std.Thread.spawn(.{}, right, .{});
    go.store(true, .seq_cst); // Both handles are ready.
    while (go.load(.seq_cst)) std.atomic.spinLoopHint();
}`,
);

threadCase(
  "zig",
  "Owner exits holding a lock",
  failure,
  `const std = @import("std");
var m: std.Io.Mutex = .init;

fn work() void {
    std.Io.Threaded.mutexLockUncancelable(&m);
}

pub fn main() !void {
    const t = try std.Thread.spawn(.{}, work, .{});
    t.join();
    std.Io.Threaded.mutexLockUncancelable(&m);
}`,
);

threadCase(
  "zig",
  "Worker frees shared memory",
  failure,
  `const std = @import("std");
const allocator = std.heap.wasm_allocator;

fn release(bytes: []u8) void {
    allocator.free(bytes);
}

pub fn main() !void {
    const bytes = try allocator.alloc(u8, 8);
    const worker = try std.Thread.spawn(.{}, release, .{bytes});
    worker.join();
    bytes[0] = 1;
}`,
);

threadCase(
  "zig",
  "Worker writes past the heap",
  failure,
  `const std = @import("std");

fn write(ptr: [*]u8, index: usize) void {
    ptr[index] = 42;
}

pub fn main() !void {
    const bytes = try std.heap.wasm_allocator.alloc(u8, 8);
    defer std.heap.wasm_allocator.free(bytes);
    const worker = try std.Thread.spawn(.{}, write, .{ bytes.ptr, bytes.len });
    worker.join();
}`,
);

threadCase(
  "zig",
  "Worker integer overflow",
  failure,
  `const std = @import("std");

fn work(n: u8) void {
    _ = n + 1;
}

pub fn main() !void {
    const worker = try std.Thread.spawn(.{}, work, .{255});
    worker.join();
}`,
);

threadCase(
  "zig",
  "Data race",
  race,
  `${raceNote}

const std = @import("std");
var count: u32 = 0;

fn work() void {
    // Volatile does not make an increment atomic.
    const ptr: *volatile u32 = &count;
    for (0..1000) |_| ptr.* += 1;
}

pub fn main() !void {
    const a = try std.Thread.spawn(.{}, work, .{});
    const b = try std.Thread.spawn(.{}, work, .{});
    a.join();
    b.join();
    std.debug.print("Racy total = {d}\\n", .{count});
}`,
);

threadCase(
  "zig",
  "Condition variable (valid)",
  null,
  `const std = @import("std");
var mutex: std.Io.Mutex = .init;
var cond: std.Io.Condition = .init;
var ready = false;
fn worker(io: std.Io) void {
    mutex.lockUncancelable(io);
    defer mutex.unlock(io);
    ready = true;
    cond.signal(io);
}
pub fn main(init: std.process.Init) !void {
    const io = init.io;
    try mutex.lock(io);
    const t = try std.Thread.spawn(.{}, worker, .{io});
    while (!ready) try cond.wait(io, &mutex);
    mutex.unlock(io);
    t.join();
    std.debug.print("ok\\n", .{});
}`,
);

threadCase(
  "c",
  "Lock twice",
  failure,
  `#include <pthread.h>
pthread_mutex_t m=PTHREAD_MUTEX_INITIALIZER;
int main(void) {
    pthread_mutex_lock(&m);
    pthread_mutex_lock(&m);
}`,
);

threadCase(
  "c",
  "Double unlock",
  failure,
  `#include <pthread.h>
pthread_mutex_t m=PTHREAD_MUTEX_INITIALIZER;
int main(void) {
    pthread_mutex_lock(&m);
    pthread_mutex_unlock(&m);
    pthread_mutex_unlock(&m);
}`,
);

threadCase(
  "c",
  "Unlock from another thread",
  failure,
  `#include <pthread.h>
static pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;

static void *work(void *arg) {
    pthread_mutex_unlock(&m);
    return arg;
}

int main(void) {
    pthread_t t;
    pthread_mutex_lock(&m);
    if (pthread_create(&t, NULL, work, NULL)) return 2;
    return pthread_join(t, NULL);
}`,
);

threadCase(
  "c",
  "C11 mutex ownership",
  failure,
  `#include <threads.h>
mtx_t m;
int work(void *unused) {
    (void)unused;
    return mtx_unlock(&m);
}
int main(void) {
    thrd_t t;
    if (mtx_init(&m,mtx_plain) || mtx_trylock(&m)) return 2;
    if (thrd_create(&t,work,0)) return 3;
    thrd_join(t,0);
}`,
);

threadCase(
  "c",
  "Three locks in a cycle",
  failure,
  `#include <stdatomic.h>
#include <pthread.h>
pthread_mutex_t locks[3] = {PTHREAD_MUTEX_INITIALIZER, PTHREAD_MUTEX_INITIALIZER,
                            PTHREAD_MUTEX_INITIALIZER};
atomic_int ready;
void *work(void *p) {
    int i = *(int *)p;
    pthread_mutex_lock(&locks[i]);
    atomic_fetch_add(&ready,1);
    while (atomic_load(&ready) < 3) {}
    pthread_mutex_lock(&locks[(i+1)%3]);
    return p;
}
int main(void) {
    int ids[] = {0,1,2};
    pthread_t a,b;
    if (pthread_create(&a,0,work,&ids[1]) || pthread_create(&b,0,work,&ids[2])) return 2;
    work(&ids[0]);
}`,
);

threadCase(
  "c",
  "Circular joins",
  failure,
  `#include <pthread.h>
#include <stdatomic.h>
pthread_t a,b;
atomic_int go;
void *left(void *p) {
    while (!atomic_load(&go)) {}
    pthread_join(b,0);
    return p;
}
void *right(void *p) {
    while (!atomic_load(&go)) {}
    pthread_join(a,0);
    return p;
}
int main(void) {
    if (pthread_create(&a, NULL, left, NULL)) return 1;
    if (pthread_create(&b, NULL, right, NULL)) return 1;
    atomic_store(&go,1);
    while (atomic_load(&go)) {}
}`,
);

threadCase(
  "c",
  "C11 circular joins",
  failure,
  `#include <stdatomic.h>
#include <threads.h>
thrd_t a,b;
atomic_bool ready;
int work(void *arg) {
    while (!atomic_load(&ready)) {}
    return thrd_join(*(thrd_t*)arg,0);
}
int main(void) {
    if (thrd_create(&a, work, &b) || thrd_create(&b,work,&a)) return 1;
    atomic_store(&ready,1);
    while(atomic_load(&ready)) {}
}`,
);

threadCase(
  "c",
  "Owner exits holding a lock",
  failure,
  `#include <pthread.h>
pthread_mutex_t m=PTHREAD_MUTEX_INITIALIZER;
void *work(void *x) { pthread_mutex_lock(&m); return x; }
int main(void) {
    pthread_t t;
    if (pthread_create(&t, NULL, work, NULL)) return 1;
    pthread_join(t,0);
    pthread_mutex_lock(&m);
}`,
);

threadCase(
  "c",
  "Worker frees shared memory",
  failure,
  `#include <pthread.h>
#include <stdlib.h>

static void *release(void *p) {
    free(p);
    return NULL;
}

int main(void) {
    int *p = malloc(sizeof *p);
    if (!p) return 2;
    pthread_t t;
    if (pthread_create(&t, NULL, release, p)) return 3;
    pthread_join(t, NULL);
    *p = 42;
}`,
);

threadCase(
  "c",
  "Worker writes past the heap",
  failure,
  `#include <pthread.h>
#include <stdlib.h>

static void *write_value(void *arg) {
    int *p = arg;
    p[4] = 9;
    return NULL;
}

int main(void) {
    int *p = calloc(4, sizeof *p);
    if (!p) return 2;
    pthread_t t;
    if (pthread_create(&t, NULL, write_value, p)) return 3;
    pthread_join(t, NULL);
    free(p);
}`,
);

threadCase(
  "c",
  "Worker integer overflow",
  failure,
  `#include <limits.h>
#include <pthread.h>

static void *work(void *arg) {
    volatile int n = INT_MAX;
    n = n + 1;
    return arg;
}

int main(void) {
    pthread_t t;
    if (pthread_create(&t, NULL, work, NULL)) return 2;
    return pthread_join(t, NULL);
}`,
);

threadCase(
  "c",
  "Data race",
  race,
  `${raceNote}

#include <pthread.h>
#include <stdio.h>

// Volatile does not make an increment atomic.
static volatile int total;

static void *work(void *arg) {
    for (int i = 0; i < 1000; ++i) ++total;
    return arg;
}

int main(void) {
    pthread_t a, b;
    if (pthread_create(&a, NULL, work, NULL)) return 2;
    if (pthread_create(&b, NULL, work, NULL)) return 3;
    pthread_join(a, NULL);
    pthread_join(b, NULL);
    printf("Racy total = %d\\n", total);
}`,
);

threadCase(
  "c",
  "Timed condition (valid)",
  null,
  `#include <pthread.h>
#include <errno.h>
#include <time.h>
#include <stdio.h>

int main(void) {
    pthread_mutex_t m = PTHREAD_MUTEX_INITIALIZER;
    pthread_cond_t cv = PTHREAD_COND_INITIALIZER;
    struct timespec past = {0};
    pthread_mutex_lock(&m);
    int rc = pthread_cond_timedwait(&cv, &m, &past);
    pthread_mutex_unlock(&m);
    pthread_cond_destroy(&cv);
    pthread_mutex_destroy(&m);
    if (rc != ETIMEDOUT) return 2;
    puts("ok");
}`,
);

threadCase(
  "c",
  "Error-checking mutex (valid)",
  null,
  `#include <pthread.h>
#include <errno.h>

int main(void) {
    pthread_mutexattr_t attr;
    pthread_mutexattr_init(&attr);
    pthread_mutexattr_settype(&attr, PTHREAD_MUTEX_ERRORCHECK);

    pthread_mutex_t m;
    pthread_mutex_init(&m, &attr);
    if (pthread_mutex_lock(&m)) return 1;
    if (pthread_mutex_lock(&m) != EDEADLK) return 2;
    if (pthread_mutex_unlock(&m)) return 3;
    if (pthread_mutex_unlock(&m) != EPERM) return 4;
    pthread_mutex_destroy(&m);
    pthread_mutexattr_destroy(&attr);
}`,
);

// The shared examples are standalone programs in the common subset of
// C23 and C++23. Use runtime inputs to exercise the generated checks.
function nativeCase(
  group,
  name,
  body,
  headers = "",
  prelude = "",
  languages = ["c", "cpp"],
  options = null,
) {
  const includes = headers
    .split(" ")
    .filter(Boolean)
    .map((h) => "#include <" + h + ".h>")
    .join("\n");
  const main =
    "int main(void) {\n    " + body.trim().replaceAll("\n", "\n    ") + "\n}";
  const source = [includes, prelude, main].filter(Boolean).join("\n\n");
  for (const lang of languages) add(lang, group, name, options, source);
}
function arithmetic(name, body, headers = "", languages) {
  nativeCase("Arithmetic", name, body, headers, "", languages, failure);
}
add(
  "c",
  "Arithmetic",
  "Integer overflow",
  failure,
  `#include <limits.h>

int increment(int value) {
    return value + 1;
}

int main(void) {
    return increment(INT_MAX);
}
`,
);
arithmetic(
  "Integer overflow",
  `volatile int n = INT_MAX;
n = n + 1;`,
  "limits",
  ["cpp"],
);
arithmetic(
  "Signed subtraction",
  `volatile int n = INT_MIN;
n = n - 1;`,
  "limits",
);
arithmetic(
  "Signed multiplication",
  `volatile int n = 50000;
n = n * n;`,
);
arithmetic(
  "Negate minimum integer",
  `volatile int n = INT_MIN;
n = -n;`,
  "limits",
);
arithmetic(
  "64-bit overflow",
  `volatile long long n = LLONG_MAX;
n = n + 1;`,
  "limits",
);
arithmetic(
  "Division by zero",
  `volatile int zero = 0;
zero = 42 / zero;`,
  "",
  ["c"],
);
add(
  "cpp",
  "Arithmetic",
  "Division by zero",
  failure,
  `int divide(int a, int b) {
    return a / b;
}

int main() {
    return divide(42, 0);
}
`,
);
arithmetic(
  "Signed division overflow",
  `volatile int n = INT_MIN;
n = n / -1;`,
  "limits",
);
arithmetic(
  "Remainder by zero",
  `volatile int zero = 0;
zero = 42 % zero;`,
);
arithmetic(
  "Remainder overflow",
  `volatile int n = INT_MIN;
n = n % -1;`,
  "limits",
);
arithmetic(
  "Negative shift count",
  `volatile int bits = -1;
bits = 16 >> bits;`,
);
arithmetic(
  "Shift by word width",
  `volatile int bits = 32;
bits = 1u << bits;`,
);
arithmetic(
  "Shift a negative value",
  `volatile int n = -2;
n = n << 1;`,
  "",
  ["c"],
);
arithmetic(
  "Float outside int range",
  `volatile double large = 1e100;
volatile int n = (int)large;
(void)n;`,
);
arithmetic(
  "NaN to integer",
  `volatile double value = NAN;
volatile int n = (int)value;
(void)n;`,
  "math",
);
arithmetic(
  "Float division check",
  `// Extra playground check, including IEEE floating-point division.
volatile double zero = 0.0;
zero = 1.0 / zero;`,
);

arithmetic(
  "Count leading zeros of zero",
  `// Zero triggers a sanitizer error. Try 8 to see 28 leading zeros.
volatile unsigned int n = 0;
printf("Leading zeros = %d\\n", __builtin_clz(n));`,
  "stdio",
);

arithmetic(
  "Count trailing zeros of zero",
  `// Zero triggers a sanitizer error. Try 8 to see 3 trailing zeros.
volatile unsigned int n = 0;
printf("Trailing zeros = %d\\n", __builtin_ctz(n));`,
  "stdio",
);
nativeCase(
  "Arithmetic",
  "Unsigned wrap (valid)",
  `volatile unsigned int n = UINT_MAX;
n = n + 1;
return n != 0;`,
  "limits",
);

nativeCase(
  "Arithmetic",
  "Narrowing conversions",
  `// Check warns about possible loss. Run shows which values changed.
// Try 7 (both fit), then 8 (only the byte fits).
volatile unsigned int input = 300;
unsigned char byte = input;
struct { unsigned char low : 3, high : 5; } bits;
bits.low = input;
printf("Byte = %d, three bits = %d\\n", byte, bits.low);`,
  "stdio",
);

function zigCase(group, name, options, body, prelude = "") {
  const main =
    "pub fn main() !void {\n    " +
    body.trim().replaceAll("\n", "\n    ") +
    "\n}";
  add(
    "zig",
    group,
    name,
    options,
    [prelude, main].filter(Boolean).join("\n\n"),
  );
}

// Keep values out of comptime so Debug mode can report the failing line.
function zigCheck(group, name, options, parameter, value, body, types = "") {
  const check =
    "fn check(" +
    parameter +
    ") void {\n    " +
    body.replaceAll("\n", "\n    ") +
    "\n}";
  zigCase(
    group,
    name,
    options,
    "check(" + value + ");",
    [types, check].filter(Boolean).join("\n\n"),
  );
}
const mathCheck = (...args) => zigCheck("Arithmetic", ...args);
add(
  "zig",
  "Arithmetic",
  "Integer overflow",
  failure,
  `fn increment(n: u8) u8 {
    return n + 1;
}

pub fn main() void {
    _ = increment(255);
}
`,
);
mathCheck("Unsigned underflow", failure, "n: u8", "0", "_ = n - 1;");
mathCheck("Signed multiplication", failure, "n: i16", "300", "_ = n * n;");
mathCheck("Negate minimum integer", failure, "n: i8", "-128", "_ = -n;");
mathCheck(
  "64-bit overflow",
  failure,
  "n: u64",
  "0xffff_ffff_ffff_ffff",
  "_ = n + 1;",
);
mathCheck("Division by zero", failure, "n: u32", "0", "_ = 42 / n;");
mathCheck(
  "Signed division overflow",
  failure,
  "n: i32",
  "-1",
  "_ = @divTrunc(@as(i32, -2147483648), n);",
);
mathCheck("Remainder by zero", failure, "n: u32", "0", "_ = 42 % n;");
mathCheck(
  "Negative modulus",
  null,
  "n: i32",
  "-3",
  "if (@mod(@as(i32, 7), n) != -2) unreachable;",
);
mathCheck(
  "Inexact division",
  failure,
  "n: u32",
  "3",
  "_ = @divExact(@as(u32, 10), n);",
);
mathCheck(
  "Exact left shift loses bits",
  failure,
  "n: u8",
  "128",
  "_ = @shlExact(n, 1);",
);
mathCheck(
  "Exact right shift loses bits",
  failure,
  "n: u8",
  "3",
  "_ = @shrExact(n, 1);",
);
mathCheck(
  "Truncating integer cast",
  failure,
  "n: u16",
  "256",
  "_ = @as(u8, @intCast(n));",
);
mathCheck(
  "Negative to unsigned",
  failure,
  "n: i16",
  "-1",
  "_ = @as(u16, @intCast(n));",
);
mathCheck(
  "Float outside int range",
  failure,
  "n: f64",
  "1e100",
  "_ = @as(i32, @intFromFloat(n));",
);
mathCheck(
  "NaN to integer",
  failure,
  "n: f32",
  "@bitCast(@as(u32, 0x7fc00000))",
  "_ = @as(i32, @intFromFloat(n));",
);
mathCheck(
  "Explicit wrap (valid)",
  null,
  "n: u8",
  "255",
  "if (n +% 1 != 0) unreachable;",
);

add(
  "zig",
  "Headers",
  "Supports",
  null,
  String.raw`// Zig 0.17.1   |   Linux x86-64 GNU vs the WebAssembly playground
//
// On Linux, std can use a kernel, a process and a filesystem. Here the
// same Zig version targets wasm32-wasi in Debug mode, without linked libc.
// Pointers, usize and isize are 32 bits. Integers with explicit widths keep
// those widths. The C and C++ tabs have a separate libc and separate files.
// The baseline is Zig 0.17.1 targeting x86_64-linux-gnu with libc. Here
// std.Io uses the playground's patched Threaded backend in both modes.
// std.posix and std.os.wasi have different types and error sets. Match
// errors by name. Raw flags, errno numbers and structs are target-specific.
// The std reader includes all targets. The inventory below lists names
// whose addresses fail to compile. The notes here cover known runtime
// differences, including calls that succeed with limited effects.
//
// Supported with different behavior
//   On Linux a program thread can pause to run a signal handler.
//   With threads enabled here, one dedicated worker handles menu signals
//   and alarms. If a handler sleeps, the next one on that worker waits.
//   Main and child threads can keep running. Repeated sends of the same
//   pending signal merge. Force kill bypasses the worker.
//   Set a lock-free atomic flag and do slow work in the main loop.
//   An unblocked posix.raise calls its handler on the calling thread.
//   A blocked raise stays with its caller. Another thread can raise a
//   signal while an external handler is running. The signal worker has
//   its own TLS and a 2 MiB stack outside the child limit. It cannot
//   interrupt another worker's read or force it to release a lock.
//   posix.SIG supports HUP, INT, QUIT, ABRT, USR1, USR2, ALRM, TERM and
//   KILL. KILL cannot be blocked, caught or ignored. The default action
//   ends the run without a core dump. Traps do not raise a host signal.
//   No real-time queue, alternate signal stacks or host process signals.
//   posix.signal returns error.InvalidSignal for an unsupported number
//   or an attempt to catch KILL. posix.sigaction assumes valid input and
//   can trap on rejection. Use flags 0 or SA.RESTART. The flag cannot
//   make another worker's blocking call return early with EINTR.
//   Each child inherits the creator's mask. An external handler can
//   run if any program thread allows delivery. Block the signal before
//   spawning children and pass a nonempty blocked set to posix.sigwait.
//   It takes one pending signal. Invalid sets give error.InvalidSignalSet.
//   One alarm per run uses whole seconds. A new alarm replaces the old.
//   Without threads, alarm returns 0 without scheduling. sigwait gives
//   error.InvalidSignalSet if nothing matching is pending. Force kill
//   is the only external action in this mode.
//
// Partially supported
//   File locks and pipes work within a run. See Files for conflict errors.
//   posix.ppoll accepts a timeout. A non-null mask gives error.Unexpected.
//
// Unsupported operations
//   No host processes, sockets or Linux syscalls. See Process and Network
//   for runtime errors. The function address comparison lists compile failures.
//
// Getting started
//   Take std.process.Init in main. Use init.io for I/O and init.gpa for
//   checked allocations. Args start with program.wasm. Use iterateAllocator
//   with deinit, or toSlice with an arena. init.environ_map starts empty.
//   It is writable for this run. Preopens are stdin, stdout, stderr and ".".
//   Read stdin with readStreaming. End of input gives error.EndOfStream.
//   std.posix.read returns 0 at EOF. stdout and stderr share Output.
//   std.debug.print goes to stderr. Flush buffered writers before reading.
//   The editor adds one newline per submission. stdin delivers UTF-8 bytes.
//   File.stdin().stat reports .file. Treat it as a streaming input source
//   even when its backing buffer looks like a seekable file.
//   Output decodes stdout and stderr separately as UTF-8. There is no
//   terminal driver, job control or signal generation from input bytes.
//   Interactive input and workers depend on cross-origin isolation and
//   shared memory. Without interactive input the program sees EOF.
//   The compiler sees one build root and a snapshot of the virtual tree.
//   Use @import or @embedFile. Use real directory names in import paths.
//   No project build runner, package manager, native linker or @cImport.
//
// Files   |   std.Io.Dir and std.Io.File
//   Dir.cwd() starts at "/". process.setCurrentDir and setCurrentPath
//   change the working directory for all threads. Use process.currentPath
//   or currentPathAlloc to read it. Absolute paths always start at "/".
//   Open, create, iterate, read, write, seek, stat, rename and delete work
//   in memory. Files survive normal runs within Zig. Force kill drops edits.
//   The implicit /tmp is available at startup. No mounts, /proc or host
//   devices. Parent traversal stops at /. Symlinks restart there for
//   absolute targets. A lookup follows at most 40 links. Components can
//   use 255 bytes and link targets 4095 bytes. Use valid UTF-8. Invalid
//   bytes can collapse to the same replacement character in the host.
//   After a rename, process.currentPath tracks the directory's new name.
//   The run owns its handles, offsets and locks. Only the tree survives.
//   A return or reported program fault can save changes. Default signal
//   termination and Force kill discard them. Tabs do not synchronize.
//   Contents and link targets share a 512 MiB quota. Holes count in full.
//   Hard links share data. An unlinked open file counts until last close.
//   Local backup allows up to 5 MiB of base64 file data, subject to the
//   browser's storage limit. Clearing site data can remove saved files.
//   File.sync and posix.fdatasync cannot force data to disk. On pipes,
//   both give error.Unexpected because SyncError has no invalid-argument
//   variant. Raw WASI fd_sync and fd_datasync give INVAL, like Linux
//   EINVAL. File.createMemoryMap uses a copy.
//   Use MemoryMap.read to refresh it and MemoryMap.write to flush it.
//   There is no shared kernel mapping.
//   posix.openat and openatZ support regular files. Io.Threaded.dup2
//   shares an offset and Io.Threaded.pipe2 creates a 64 KiB pipe.
//   File.stat reports .named_pipe for both anonymous ends, one inode,
//   initial mode 0600 and size zero. File.setLength returns error.NonResizable.
//   Preview 1 has no FIFO type. Its raw filestat uses UNKNOWN and device
//   1 for pipes. The virtual tree uses device 0. File.setPermissions
//   and File.setTimestamps update both ends of a pipe.
//   There is no named FIFO backend.
//   Opens and pipes reuse the lowest free descriptors. The run has 4096
//   slots including standard streams and the preopen. A full table gives
//   error.ProcessFdQuotaExceeded.
//   Each pipe write of up to 4096 bytes is atomic. Larger writes may be
//   short. After the last reader closes, File.writeStreamingAll returns
//   error.BrokenPipe without SIGPIPE. Use Io.Threaded.closeFd on unused ends.
//   If a nonblocking pipe is empty, posix.read gives error.WouldBlock
//   while a writer remains open and 0 at EOF. Single-threaded pipe I/O
//   also returns immediately when it would wait. For pipe2 use .{} or
//   .{ .NONBLOCK = true }. Other pipe2 flags give error.Unexpected.
//   No process can inherit a descriptor or share the run's locks.
//   Dir.hardLink links by path. symLink and readLink handle symbolic links.
//   openFile follows links by default. Pass .follow_symlinks = false to
//   reject a final symlink. setTimestamps and setTimestampsNow work by path
//   or handle. Dir.setTimestamps gives error.Unexpected on a missing
//   path or a symlink loop. Explicit times clamp to the unsigned 64-bit
//   WASI nanosecond range. Automatic updates use millisecond wall time.
//   A nonzero read request updates atime even at EOF. An empty read
//   leaves it alone. setLength updates mtime and ctime even at the same
//   length. A linked directory has nlink 2 plus its immediate subdirectory
//   count. Size follows Linux tmpfs (20 bytes per entry including . and
//   ..). File.Stat.block_size is 4096 for virtual files. WASI filestat
//   has no block counts. Inode numbers can change across runs.
//   Virtual uname reports wasi / (none) / wasm32. gethostname gives (none).
//
// File operations that differ or fail
//   Dir.realPath* and File.realPath resolve virtual paths. Open files
//   follow renames. Removing the opened name gives FileNotFound even
//   if another link survives. File.hardLink works on a linked file.
//   std.os.wasi.fd_fdstat_get and fd_fdstat_set_flags read and change flags.
//   Files accept .APPEND and .NONBLOCK. Pipes accept .NONBLOCK.
//   Duplicates share changes. A separate open has independent flags.
//   The C runtime tracks FD_CLOEXEC separately. Preview 1 has no exec
//   or close-on-exec flag. Use Io.Threaded.dup2 for an explicit slot.
//   With posix.openat and .APPEND, reads start at zero. Streaming writes
//   append at the current end of the file, even after a read or a seek.
//   File.writePositionalAll respects its offset, like POSIX pwrite.
//   On "abc", writing "X" at 0 gives "Xbc". Linux pwrite with O_APPEND
//   gives "abcX". Open without append for portable positional updates.
//   Raw WASI fd_pwrite skips empty vectors even beyond EOF. On writable
//   regular files fd_allocate returns INVAL for length 0. Read-only
//   handles give BADF. Neither error grows the file.
//   posix.openat and openatZ reject EXEC, SEARCH, DSYNC, RSYNC and SYNC
//   with error.Unexpected. An absolute path still needs a valid directory
//   handle. Use Dir.cwd().handle. Linux openat ignores it in this case.
//   Combining .CREAT and .DIRECTORY returns error.BadPathName (WASI
//   INVAL). Use createDir followed by openDir. WASI path_symlink rejects
//   an empty target with NOENT and path_readlink requires a nonzero
//   buffer size (INVAL). fd_advise on a pipe returns SPIPE.
//   Opening a directory for writing gives error.IsDir. Use Dir.openDir.
//   File.setLength on a read-only file returns error.NonResizable.
//   File.lock, tryLock, unlock and downgradeLock are advisory. Separate
//   opens compete even through hard links. Closing the last duplicate
//   releases the lock. On conflict, tryLock returns false. openFile and
//   createFile with lock_nonblocking return error.WouldBlock.
//   With threads off, a conflict also gives error.WouldBlock for blocking
//   openFile or createFile. File.lock returns error.Unexpected. Use tryLock.
//   Dir.setPermissions, setFilePermissions and File.setPermissions
//     change the mode. Owner bits control opens and directory access.
//     The creation mask starts at 0022. Existing open files keep access.
//     No user or group database, ACLs or sticky-directory enforcement.
//     Dir.setOwner, setFileOwner and File.setOwner give Unexpected.
//   No terminal controls
//     File.supportsAnsiEscapeCodes is false. enableAnsiEscapeCodes returns
//     error.NotTerminalDevice. Use plain text.
//
// Process and memory   |   std.process
//   error.OperationUnsupported
//     spawn, run, replace, openExecutable,
//     executablePath, executablePathAlloc, executableDirPath and
//     executableDirPathAlloc. No Child.wait or kill without a child process.
//   No native user database or executable image
//     getUserInfo and getBaseAddress fail to compile. posixGetUserInfo
//     would need your own /etc/passwd. Args.iterate, Args.Iterator.init,
//     Args.Iterator.Posix.next and skip, Environ.getPosix and
//     createPosixBlock assume a native layout. Use the Init APIs above.
//   No host memory information
//     totalSystemMemory returns error.UnknownTotalSystemMemory.
//     lockMemory, lockMemoryAll and protectMemory lack OS support.
//     unlockMemory, unlockMemoryAll and raiseFileDescriptorLimit do nothing.
//     Use init.gpa instead of heap.PageAllocator.map, realloc and unmap.
//     The runner tries 512, 256 then 128 MiB at startup. Stacks and heap
//     share one memory. The runner never retries a started program.
//     No native stack guard pages, host CPU affinity, process resource
//     limits or native address-space layout. Sanitizers check a subset
//     of accesses. They cannot diagnose data races or every leak.
//
// Threads, tasks and clocks
//   std.Thread.getCpuCount reports the worker limit, excluding main.
//   Default 8 children, maximum 64. Main stack 32 MiB, child default 2 MiB.
//   Thread.spawn, join and detach use workers. Join before main returns.
//   Thread.setName stores up to 15 bytes. getName returns null for an
//   unnamed thread. Thread.yield gives the host a turn with threads on.
//   The browser chooses which worker runs next.
//   With threads off, getCpuCount is 1, spawn returns SystemResources,
//   Io.async runs inline and Io.concurrent returns ConcurrencyUnavailable.
//   Future.cancel and Group.cancel are cooperative. Use io.checkCancel()
//   in compute loops. Give raw threads your own stop flag. A cancellable
//   I/O wait can return error.Canceled and run defers. Force kill stops
//   all workers without waiting for defers. Detached work can be cut off.
//   Io.Batch.awaitConcurrent and Io.operateTimeout wait for streaming
//   file reads and writes. posix.poll and ppoll support descriptors
//   and deadlines. Pass null for the ppoll signal mask. Timeouts round
//   up to milliseconds. POLL.OUT requires at least 4096 free bytes.
//   When the last writer closes, POLL.HUP accompanies requested POLL.IN
//   until the pipe drains. Then only POLL.HUP remains. Closing the last
//   reader adds POLL.ERR. Both apply even with events zero. More than
//   4096 entries in one call gives error.Unexpected. The host checks
//   blocked descriptors periodically. Browser scheduling can delay a
//   short timeout. For other operation types, Batch and operateTimeout
//   can report error.ConcurrencyUnavailable.
//   Io.Clock.real uses wall time. awake and boot share a monotonic clock.
//   cpu_process and cpu_thread give zero from now and ClockUnavailable
//   from resolution. Use awake to measure elapsed time. io.randomSecure
//   obtains bytes from Web Crypto. There is no host time-zone database.
//
// Network   |   std.Io.net
//   Parse and format addresses locally. No sockets or host DNS.
//   IpAddress.listen, bind and connect return NetworkDown. UnixAddress.listen
//   and connect return AddressFamilyUnsupported. Socket.createPair returns
//   OperationUnsupported. Interface.name and Interface.Name.resolve have
//   no interfaces and give error.InterfaceNotFound. HostName.lookup,
//   connect and connectMany cannot reach DNS.
//   No usable Server.accept, Stream.read, readWithControl, reader, writer,
//   readerWithControl, shutdown, Socket.send, sendTimeout, sendMany, sendManyTimeout, receive,
//   receiveTimeout or receiveManyTimeout. cmsg.data, len and Iterator.next
//   depend on native control messages. No HTTP connections, request or fetch
//   via std.http.Client. Parsing and in-memory protocol code are separate.
//
// Low-level APIs   |   std.posix
//   You can use read, fdatasync, gethostname, uname and program
//   signals (raise, signal, sigaction, sigprocmask, sigpending, sigwait and
//   the sigset helpers). See the signal and alarm rules at the top.
//   Missing Linux operations, including calls with no usable WASI ABI
//     sync, syncfs, memfd_create, memfd_createZ,
//     name_to_handle_at, name_to_handle_atZ, fanotify_init, fanotify_mark,
//     fanotify_markZ, getpeername, setsockopt, tcgetattr, tcsetattr, tcgetpgrp,
//     tcsetpgrp, getppid, kill, reboot, signalfd, sigaltstack, sched_getaffinity,
//     getrlimit, setrlimit, getrusage, prctl, ptrace, perf_event_open, sysctl,
//     getSelfPhdrs, dl_iterate_phdr, mmap, munmap, mremap, msync, mincore,
//     madvise. Use Io.Dir and Io.File for portable file operations.
//
// Target-specific code
//   No Linux syscalls (std.os.linux), linked glibc (std.c), dynamic loader
//   (DynLib.open, openZ, lookup, close), io_uring or kernel event backends.
//   Use Io.Threaded through init.io. Native ELF relocation, process stack
//   unwinding, segfault handlers and native debug file discovery are outside
//   this target. The runner supplies Wasm diagnostics and source locations.
//   This list covers known OS boundaries. Generic calls depend on the types
//   you supply. The example after the inventory runs in both modes.
//
// Reading the Zig inventory
//   Of 9581 indexed function names, 5569 accept an address on all three
//   targets and 3080 fail this check on all three. Generic declarations
//   can require concrete types. The next list covers the 920 accepted
//   on Linux and rejected in both Wasm modes. It includes aliases,
//   implementation helpers and APIs for other operating systems.
//   These 12 names pass only in the two Wasm builds. Some are internal
//   helpers. Taking an address does not establish a callable public API.
//     std.posix.alarm, std.posix.signal, std.posix.sigpending,
//     std.posix.sigwait, std.process.Args.Iterator.Wasi.init,
//     std.Io.Threaded.statFromPosix, std.c.Stat.fromFilestat,
//     std.c.Stat.atime, std.c.Stat.ctime, std.c.Stat.mtime,
//     std.c.timespec.fromTimestamp, std.c.timespec.toTimestamp
//
// Function address comparison
// 920 names accepted on x86_64-linux-gnu with libc and rejected
// in one or both Wasm modes. Join each heading to a name with a dot.
// This checks compilation only. See the runtime limits above.
// Generated by zig-build/tests/zig_support.py from the Zig std index.
//
// Standard library and backend helpers
// std.Build.Dependency
//   artifact module namedLazyPath namedWriteFiles
// std.Build.Serialize
//   write
// std.Build
//   serializeConfigurationExiting
// std.DynLib
//   close open openZ
// std.Io.Kqueue
//   createFileDescriptor kevent
// std.Io.Threaded
//   QueryObjectName addressFromPosix addressToPosix chdir fchdir
//   posixAddressFamily posixExecveat statusToTerm waitForApcOrAlert
// std.Io.Uring
//   dup2 pipe2
// std.Io.net.cmsg.Iterator
//   next
// std.Io.net.cmsg
//   data len
// std.debug.Dwarf.SelfUnwinder
//   computeRules deinit getFp init next regNative
// std.debug.ElfFile.DebugInfoSearchPaths
//   native
// std.debug.ElfFile
//   deinit load
// std.debug.Info
//   deinit load resolveAddresses
// std.debug.MachOFile
//   deinit load lookupSymbolName
// std.debug
//   attachSegfaultHandler updateSegfaultHandler
// std.debug.cpu_context
//   fromWindowsContext
// std.elf.DynamicSectionBufferIterator
//   next
// std.heap.PageAllocator
//   map realloc unmap
// std.heap
//   defaultQueryPageSize
// std.pie
//   relocate
// std.posix
//   getpeername getppid getrlimit getrusage kill madvise memfd_create
//   memfd_createZ mincore mmap mremap msync munmap perf_event_open ptrace reboot
//   sched_getaffinity setrlimit setsockopt sigaltstack signalfd sync syncfs
//   sysctl tcgetattr tcsetattr
// std.process.Args.Iterator.Posix
//   next skip
// std.process.Args.Iterator
//   init
// std.process.Args
//   iterate
// std.process.Environ
//   createPosixBlock getPosix
// std.process
//   getBaseAddress getUserInfo
// std.zig
//   resolveGlobalCacheDir
// std.zig.system.windows
//   detectRuntimeVersion
//
// C bindings
// std.c.W
//   EXITSTATUS IFEXITED IFSIGNALED IFSTOPPED STOPSIG TERMSIG
// std.c
//   _Exit _exit _lwp_park _lwp_self _lwp_unpark _lwp_unpark_all abort abs accept
//   accept4 access alarm atan atoi atol atoll bind bsearch bzero calloc chdir
//   chmod closedir closelog connect copysign div dl_iterate_phdr dlclose dlerror
//   dlopen dlsym dn_expand dup dup2 dup3 elf_aux_info endgrent endpwent
//   epoll_create1 epoll_ctl epoll_pwait epoll_wait erand48 eventfd execve
//   execveat exit faccessat fallocate fallocate64 fchdir fchmod fchmodat fchown
//   fchownat fclose fcntl fdatasync fdim fdopendir ffs ffsl ffsll fmemopen fopen
//   fopen64 fread free freeaddrinfo frexp fsync ftruncate ftruncate64 futimens
//   futimes fwrite gai_strerror getaddrinfo getauxval getcwd getegid getenv
//   geteuid getgid getgrent getgrgid getgrgid_r getgrnam getgrnam_r gethostname
//   getnameinfo getpeername getpid getppid getpwent getpwnam getpwnam_r getpwuid
//   getpwuid_r getresgid getresuid getrlimit getrlimit64 getsockname getsockopt
//   getuid hypot if_nametoindex imaxabs imaxdiv inotify_add_watch inotify_init1
//   inotify_rm_watch insque isatty jrand48 kevent kill kqueue labs ldiv link
//   linkat listen llabs lldiv lseek lseek64 lwp_gettid madvise malloc
//   memfd_create mincore mkdir mkdirat mmap mmap64 modf modff modfl mprotect
//   mremap munmap nrand48 open open64 openat openat64 opendir openlog pipe poll
//   port_alert port_associate port_create port_dissociate port_get port_getn
//   port_send port_sendn ppoll prctl pread pread64 preadv preadv64 printf prlimit
//   pthread_atfork pthread_attr_destroy pthread_attr_init
//   pthread_attr_setguardsize pthread_attr_setstack pthread_attr_setstacksize
//   pthread_cancel pthread_cond_broadcast pthread_cond_destroy
//   pthread_cond_signal pthread_cond_timedwait pthread_cond_wait pthread_create
//   pthread_detach pthread_exit pthread_get_name_np pthread_getname_np
//   pthread_getspecific pthread_getthreadid_np pthread_join pthread_key_create
//   pthread_key_delete pthread_kill pthread_mutex_destroy pthread_mutex_lock
//   pthread_mutex_trylock pthread_mutex_unlock pthread_rwlock_destroy
//   pthread_rwlock_rdlock pthread_rwlock_tryrdlock pthread_rwlock_trywrlock
//   pthread_rwlock_unlock pthread_rwlock_wrlock pthread_self pthread_set_name_np
//   pthread_setcancelstate pthread_setspecific pthread_sigmask
//   pthread_spin_destroy pthread_spin_init pthread_spin_lock pthread_spin_trylock
//   pthread_spin_unlock pwrite pwrite64 pwritev pwritev64 raise read readlink
//   readlinkat readv realloc recv recvfrom remque rename renameat rewinddir rint
//   rintf rintl rmdir sched_getaffinity seekdir sem_close sem_destroy
//   sem_getvalue sem_init sem_open sem_post sem_timedwait sem_trywait sem_wait
//   send sendfile64 sendmmsg sendmsg sendto setegid seteuid setgid setgrent
//   setlocale setlogmask setpgid setpwent setregid setresgid setresuid setreuid
//   setrlimit setrlimit64 setsid setsockopt setuid shm_unlink shutdown sigaddset
//   sigdelset sigismember signalfd sigwait statx strcasecmp strncasecmp strncmp
//   strndup strnlen strtoimax strtol strtoll strtoul strtoull strtoumax symlink
//   symlinkat sync syncfs sysctl sysctlbyname sysctlnametomib syslog tcgetattr
//   tcsetattr telldir timerfd_create timerfd_gettime timerfd_settime umask
//   umtx_sleep umtx_wakeup uname unlink unlinkat utimensat utimes waitpid wcsnlen
//   write writev
//
// Linux-specific APIs
// std.os.linux.BPF
//   map_create map_delete_elem map_get_next_key map_lookup_elem map_update_elem
//   prog_load
// std.os.linux.IoUring.BufferGroup
//   deinit init
// std.os.linux.IoUring.SubmissionQueue
//   deinit init
// std.os.linux.IoUring
//   accept accept_direct accept_multishot accept_multishot_direct bind connect
//   copy_cqe copy_cqes deinit enter free_buf_ring get_probe init init_params
//   openat openat_direct register_buffers register_eventfd register_eventfd_async
//   register_file_alloc_range register_files register_files_sparse
//   register_files_update register_napi setup_buf_ring submit submit_and_wait
//   unregister_buffers unregister_eventfd unregister_files unregister_napi
// std.os.linux
//   accept accept4 access acct bind bpf brk cachestat capget capset chdir chmod
//   chown chroot clock_getres clock_gettime clock_nanosleep clock_settime clone
//   clone2 clone5 close close_range connect copy_file_range create dup dup2 dup3
//   epoll_create epoll_create1 epoll_ctl epoll_pwait epoll_wait eventfd execve
//   execveat exit exit_group faccessat fadvise fallocate fanotify_init
//   fanotify_mark fchdir fchmod fchmodat fchmodat2 fchown fchownat fcntl
//   fdatasync fgetxattr flistxattr flock fork fremovexattr fsconfig fsetxattr
//   fsmount fsopen fspick fsync ftruncate futex futex2_requeue futex2_wait
//   futex2_waitv futex2_wake futex_3arg futex_4arg futimens getcpu getcwd
//   getdents getdents64 getegid geteuid getgid getgroups getitimer getpeername
//   getpgid getpid getppid getrandom getresgid getresuid getrlimit getrusage
//   getsid getsockname getsockopt gettid gettimeofday getuid getxattr
//   inotify_add_watch inotify_init1 inotify_rm_watch io_uring_enter
//   io_uring_register io_uring_setup ioctl kill lchown lgetxattr link linkat
//   listen listxattr llistxattr lremovexattr lseek lsetxattr madvise
//   map_shadow_stack memfd_create mincore mkdir mkdirat mknod mknodat mlock
//   mlock2 mlockall mmap mount mount_setattr move_mount mprotect mremap mseal
//   msync munlock munlockall munmap name_to_handle_at nanosleep open openat pause
//   perf_event_open pidfd_getfd pidfd_open pidfd_send_signal pipe pipe2
//   pivot_root poll ppoll prctl pread preadv preadv2 prlimit process_vm_readv
//   process_vm_writev ptrace pwrite pwritev pwritev2 read readlink readlinkat
//   readv reboot recvfrom recvmmsg recvmsg removexattr rename renameat renameat2
//   rmdir sched_get_priority_max sched_get_priority_min sched_getaffinity
//   sched_getattr sched_getparam sched_getscheduler sched_rr_get_interval
//   sched_setaffinity sched_setattr sched_setparam sched_setscheduler sched_yield
//   seccomp sendfile sendmmsg sendmsg sendto set_tid_address setegid seteuid
//   setgid setgroups setitimer setns setpgid setregid setresgid setresuid
//   setreuid setrlimit setsid setsockopt settimeofday setuid setxattr shutdown
//   sigaction sigaltstack signalfd sigprocmask socket socketpair statx symlink
//   symlinkat sync syncfs sysinfo tcdrain tcgetattr tcgetpgrp tcsetattr tcsetpgrp
//   tee tgkill timerfd_create timerfd_gettime timerfd_settime tkill umount
//   umount2 uname unlink unlinkat unshare utimensat wait4 waitid waitpid write
//   writev
// std.os.linux.io_uring_sqe
//   prep_openat prep_openat_direct
//
// Other OS namespaces (not Linux services)
// std.os.emscripten
//   _emscripten_push_main_loop_blocker
//   _emscripten_push_uncounted_main_loop_blocker emscripten_async_call
//   emscripten_async_load_script emscripten_async_run_script
//   emscripten_async_wget emscripten_async_wget2 emscripten_async_wget2_abort
//   emscripten_async_wget2_data emscripten_async_wget_data emscripten_call_worker
//   emscripten_cancel_main_loop emscripten_create_worker emscripten_debugger
//   emscripten_destroy_worker emscripten_dlopen emscripten_dlopen_promise
//   emscripten_exit_with_live_runtime emscripten_force_exit
//   emscripten_get_callstack emscripten_get_canvas_size
//   emscripten_get_compiler_setting emscripten_get_device_pixel_ratio
//   emscripten_get_main_loop_timing emscripten_get_now
//   emscripten_get_preloaded_image_data
//   emscripten_get_preloaded_image_data_from_FILE emscripten_get_screen_size
//   emscripten_get_window_title emscripten_get_worker_queue_size
//   emscripten_has_asyncify emscripten_hide_mouse emscripten_idb_async_delete
//   emscripten_idb_async_exists emscripten_idb_async_load
//   emscripten_idb_async_store emscripten_idb_delete emscripten_idb_exists
//   emscripten_idb_free_blob emscripten_idb_load emscripten_idb_load_blob
//   emscripten_idb_read_from_blob emscripten_idb_store emscripten_idb_store_blob
//   emscripten_lazy_load_code emscripten_log emscripten_num_logical_cores
//   emscripten_pause_main_loop emscripten_print_double emscripten_promise_all
//   emscripten_promise_create emscripten_promise_destroy
//   emscripten_promise_resolve emscripten_promise_then emscripten_random
//   emscripten_resume_main_loop emscripten_run_preload_plugins
//   emscripten_run_preload_plugins_data emscripten_run_script
//   emscripten_run_script_int emscripten_run_script_string
//   emscripten_scan_registers emscripten_scan_stack emscripten_set_canvas_size
//   emscripten_set_main_loop emscripten_set_main_loop_arg
//   emscripten_set_main_loop_expected_blockers emscripten_set_main_loop_timing
//   emscripten_set_socket_close_callback
//   emscripten_set_socket_connection_callback
//   emscripten_set_socket_error_callback emscripten_set_socket_listen_callback
//   emscripten_set_socket_message_callback emscripten_set_socket_open_callback
//   emscripten_set_window_title emscripten_sleep emscripten_throw_number
//   emscripten_throw_string emscripten_wget emscripten_wget_data
//   emscripten_worker_respond emscripten_worker_respond_provisionally
// std.os.plan9
//   brk_ close create errstr exit exits fd2path open openat pread pwrite read
//   sbrk write
// std.os.uefi.tables.RuntimeServices
//   queryCapsuleCapabilities
// std.os.windows.CONTEXT
//   setIp setSp
// std.os.windows
//   CloseHandle GetCurrentProcessId GetCurrentThreadId GetLastError
//   GetProcessHeap getSystemDirectoryWtf16Le peb teb
// std.os.windows.crypt32
//   CertAddEncodedCertificateToStore CertCloseStore CertEnumCertificatesInStore
//   CertFreeCertificateChain CertFreeCertificateContext CertGetCertificateChain
//   CertOpenStore CertOpenSystemStoreW CertVerifyCertificateChainPolicy
// std.os.windows.kernel32
//   CreateProcessW
// std.os.windows.ntdll
//   LdrAddRefDll LdrFindEntryForAddress LdrGetDllFullName LdrGetDllHandle
//   LdrGetDllHandleByMapping LdrGetDllHandleByName LdrGetDllHandleEx
//   LdrGetProcedureAddress LdrGetProcedureAddressEx
//   LdrGetProcedureAddressForCaller LdrLoadDll LdrRegisterDllNotification
//   LdrUnloadDll LdrUnregisterDllNotification NtAlertMultipleThreadByThreadId
//   NtAlertThread NtAlertThreadByThreadId NtAllocateVirtualMemory NtCancelIoFile
//   NtCancelIoFileEx NtCancelSynchronousIoFile NtClose NtCreateEvent NtCreateFile
//   NtCreateKeyedEvent NtCreateNamedPipeFile NtCreateSection NtCreateThreadEx
//   NtDelayExecution NtDeviceIoControlFile NtExtendSection NtFlushBuffersFile
//   NtFreeVirtualMemory NtFsControlFile NtLoadKeyEx NtLockFile NtMapViewOfSection
//   NtNotifyChangeDirectoryFileEx NtOpenFile NtOpenKey NtOpenKeyEx NtOpenThread
//   NtProtectVirtualMemory NtQueryAttributesFile NtQueryDirectoryFile
//   NtQueryInformationFile NtQueryInformationProcess NtQueryInformationThread
//   NtQueryObject NtQuerySystemInformation NtQueryValueKey
//   NtQueryVolumeInformationFile NtQueueApcThread NtReadFile NtReadVirtualMemory
//   NtReleaseKeyedEvent NtResumeThread NtSetEvent NtSetInformationFile
//   NtSetInformationObject NtSetInformationThread NtSetInformationVirtualMemory
//   NtTerminateProcess NtUnlockFile NtUnmapViewOfSection NtUnmapViewOfSectionEx
//   NtWaitForAlertByThreadId NtWaitForKeyedEvent NtWaitForSingleObject
//   NtWriteFile NtWriteVirtualMemory NtYieldExecution RtlAcquireSRWLockExclusive
//   RtlActivateActivationContextEx RtlAddVectoredExceptionHandler RtlAllocateHeap
//   RtlCaptureContext RtlCaptureStackBackTrace RtlCreateHeap
//   RtlDeleteCriticalSection RtlDestroyHeap RtlDosPathNameToNtPathName_U
//   RtlEnterCriticalSection RtlEqualUnicodeString RtlExitUserProcess RtlFreeHeap
//   RtlFreeUnicodeString RtlGetActiveActivationContext RtlGetCurrentDirectory_U
//   RtlGetFullPathName_U RtlGetSystemTimePrecise RtlGetVersion
//   RtlInitializeCriticalSection RtlLeaveCriticalSection RtlLookupFunctionEntry
//   RtlOpenCurrentUser RtlQueryPerformanceCounter RtlQueryPerformanceFrequency
//   RtlQueryRegistryValues RtlReAllocateHeap RtlReleaseActivationContext
//   RtlReleaseSRWLockExclusive RtlRemoveVectoredExceptionHandler
//   RtlReportSilentProcessExit RtlSetCurrentDirectory_U
//   RtlTryAcquireSRWLockExclusive RtlUpcaseUnicodeChar RtlVirtualUnwind
//   RtlWaitOnAddress RtlWakeAddressAll RtlWakeAddressSingle
//   RtlWakeAllConditionVariable RtlWakeConditionVariable
// End of function address comparison.

const std = @import("std");

pub fn main(init: std.process.Init) !void {
    var path: [16]u8 = undefined;
    const len = try std.process.currentPath(init.io, &path);
    std.debug.print("Root: {s}\nPointer size: {d} bytes\n", .{ path[0..len], @sizeOf(usize) });
}
`,
);

// Embedded Supports references from headers.h and headers.hpp. Keep the three-file deployment self-contained.
add(
  "c",
  "Headers",
  "Supports",
  null,
  String.raw`// C23 in the WebAssembly playground (Clang 22.1.6, wasm32 WASI)
// Find the function you need below and copy its #include into your program.
// The notes describe supported uses. Some arguments may have additional limits.
//
// Linux comparison   |   x86-64 glibc (LP64)  ->  this playground
//   This is WASI libc (SDK 31) with playground extensions. _GNU_SOURCE
//   enables selected declarations. There is no Linux kernel or glibc here.
//   The notes below cover tested cases. Search by header for working calls.
//
//   Data layout           Linux x86-64     Wasm32
//   pointer, long, size_t 8 bytes          4 bytes
//   int, wchar_t          4 bytes          4 bytes
//   time_t, off_t         8 bytes          8 bytes
//   long double           16 bytes         16 bytes
//   LDBL_MANT_DIG         64 bits          113 bits
//   EINVAL                22               28
//   ENOENT                2                44
//   ENOTSUP               95               58
//   Compare symbolic error names. Avoid sharing raw structs between targets.
//   Only FE_TONEAREST is available. FE_ALL_EXCEPT is zero. No floating-point
//   exception flags or directed rounding. A Wasm trap ends the run.
//
//   Supported with different behavior
//   The sections below distinguish POSIX rules, Linux-specific behavior
//   and limits of this runtime. They cover known differences in the
//   default SDK. Search for a function or its header for more examples.
//   For the full list of tested failures, find Unsupported operations.
//
// Signals and termination
//   On Linux, an eligible program thread can pause to run a handler.
//   With threads enabled here, one dedicated worker handles menu signals
//   and alarms. If a handler sleeps, the next one on that worker waits.
//   Main and children keep their own stacks and thread-local state.
//   The handler cannot break another thread out of read, poll or a lock.
//   SA_RESTART is the only accepted action flag. Clearing it does not
//   cause EINTR in those other threads. Use a lock-free atomic flag and
//   move slow work into the main loop. Force kill bypasses the worker.
//
//   Catchable signals are SIGHUP, SIGINT, SIGQUIT, SIGABRT, SIGUSR1,
//   SIGUSR2, SIGALRM and SIGTERM. SIGKILL cannot be blocked or caught.
//   The default action ends the run without a core dump. There are no
//   host signals, queued real-time events, siginfo or alternate stacks.
//   A trap or fatal sanitizer report cannot be caught with a signal
//   handler. Leak warnings can miss leaks or report false positives.
//   They preserve the program's exit code. No ThreadSanitizer or
//   MemorySanitizer. Only user code gets the compiler's runtime checks.
//
//   An unblocked raise runs on the caller. A blocked one stays pending
//   there. A handler can overlap a raise from another thread. Children
//   inherit the creator's mask. External delivery can proceed as soon as
//   any program thread allows it. Repeated sends of a pending signal
//   merge. Block it before creating children to receive it with sigwait.
//   Use a nonempty set of blocked signals. Invalid sets give EINVAL.
//   One alarm per run uses whole seconds. A new alarm replaces the old
//   one. Without threads, alarm returns 0 with ENOTSUP and sigwait gives
//   ENOTSUP unless a matching signal is already pending. Only Force kill
//   is available externally in that mode.
//
// Library results
//   With _GNU_SOURCE, glibc strerror_r returns a char pointer. Here it
//   returns an int. On success it writes to your buffer and returns 0.
//   A null void pointer printed with %p gives (nil) on glibc and 0 here.
//   After srand(1), the first rand() is 1804289383 on glibc and 0 here.
//   A fixed seed does not guarantee the same sequence across libraries.
//   malloc_usable_size reports the requested bytes for a live tracked block,
//   even where glibc might report allocator padding. No native mmap.
//   getpagesize returns 65536, the size of one Wasm page. No page guards,
//   memory protection or shared mappings with another program.
//
// Partially supported
// Paths, ownership and storage
//   Each language starts at / in its own tree. There are no mounts,
//   host devices or /proc. Paths are decoded as UTF-8. Invalid byte
//   sequences can become the same replacement character. Use valid UTF-8.
//   A component can use 255 bytes and a symlink target 4095 bytes.
//   A lookup follows up to 40 links. Absolute targets restart at /.
//   Use real directory names in includes through linked directories.
//   An empty symlink target fails with ENOENT. A zero-sized buffer
//   for readlink or readlinkat fails with EINVAL.
//
//   All threads share the working directory. getcwd and subsequent
//   relative opens follow a rename of that directory or an ancestor.
//   Removing it makes getcwd fail with ENOENT. Change to an absolute
//   path to resume. Synchronize renames with other threads using paths.
//   O_CREAT | O_DIRECTORY fails with EINVAL as on Linux 6.4+.
//   Use mkdir and then open with O_DIRECTORY.
//
//   Creation uses the requested mode and umask (initially 0022).
//   Only the virtual owner's bits control access. There are no other
//   users, groups, ACLs, privilege changes or sticky-directory checks.
//   Existing open files retain access after chmod. st_uid and st_gid are
//   zero placeholders. st_blksize is 4096. st_blocks counts eight
//   512-byte units per started 4 KiB of a regular file, including holes.
//   Other node types report zero blocks. These are estimates. Quota
//   still counts file bytes and link targets, without rounding.
//   A linked directory has two links plus one per child directory.
//   Size follows Linux tmpfs (20 bytes per entry including . and ..).
//   Hard links share data and metadata. Inode numbers can change across runs.
//   Explicit representable times preserve nanoseconds. Automatic updates
//   use millisecond wall time. A nonzero read request updates atime even
//   at EOF. Empty reads leave it alone. Successful truncation updates
//   mtime and ctime even when the file length stays the same.
//   tmpfile and tmpnam use .tmp-XXXXXX names in the working directory.
//   tmpfile immediately unlinks its file. tmpnam only proposes a name.
//
//   Files occupy memory through their logical end, including holes.
//   Hard links share storage. Open unlinked files still use the quota.
//   statvfs counts bytes with a block size of 1. fsync and fdatasync
//   cannot make data durable. The page receives a snapshot on return
//   or a reported program fault. Signal termination and Force kill discard
//   pending edits. A failed build never starts a run. Browser tabs do
//   not synchronize their copies.
//
// File offsets and flags
//   An O_RDWR | O_APPEND file starts reading at zero. Sequential writes
//   go to the current end. POSIX pwrite honors its explicit offset here.
//   For "abc", writing "X" at 0 gives "Xbc". Linux with O_APPEND gives
//   "abcX". Use a separate open without O_APPEND for portable updates.
//   Zero-byte positional writes leave writable regular files unchanged,
//   even beyond EOF. posix_fallocate requires a positive length and
//   returns EINVAL for an empty range without growing the file.
//   posix_fadvise validates the hint but has no backing disk to tune.
//   Invalid advice returns EINVAL. Advising a pipe returns ESPIPE.
//
//   Opens, dup and pipes share 4096 slots including 0, 1, 2 and the
//   preopened directory at 3. Keep fd 3 open for path operations.
//   sysconf(_SC_OPEN_MAX) reports the full 4096 slots, including 0 to 3.
//   F_SETFL changes O_APPEND on files and O_NONBLOCK on files and pipes.
//   Separate opens are independent. Duplicates share these flags.
//   Unsupported changes such as adding O_SYNC give ENOTSUP.
//   F_GETFD and F_SETFD read and change FD_CLOEXEC per descriptor.
//   Closed descriptors give EBADF. O_CLOEXEC sets the bit at open or
//   pipe2 time. There is no exec here, so the bit has no further effect.
//   F_DUPFD and F_DUPFD_CLOEXEC use the first free slot at or above the
//   supplied minimum (0 to 4095). Only the latter sets FD_CLOEXEC.
//   dup and dup2 clear the new bit. dup2(fd,fd) preserves it.
//
// Locks and pipes
//   Advisory locks only coordinate opens in this run. flock and record
//   locks are independent. A close on the file releases the run's POSIX
//   record locks. flock and F_OFD_* locks last until the last duplicate
//   closes. F_GETLK reports 1 for the run and -1 for an open-description
//   owner. No kernel deadlock detection. A blocking conflict without
//   threads gives EAGAIN. flock on directories or pipes gives EBADF.
//
//   Each pipe holds 64 KiB. Writes up to 4096 bytes are atomic.
//   pathconf and fpathconf report 4096 for _PC_PIPE_BUF.
//   A call that would wait returns EAGAIN without threads or in
//   nonblocking mode. A write with no readers gives EPIPE without SIGPIPE.
//   Both ends share one FIFO inode with initial mode 0600 and size zero.
//   fchmod and futimens update both ends. Both fsync and fdatasync
//   fail with EINVAL on either end. Neither operation drains the pipe.
//   FIONREAD counts queued bytes on stdin or either end of a pipe.
//   FIONBIO can change a pipe's blocking mode. On stdin it gives ENOTSUP.
//
// Readiness and terminals
//   Use poll for individual descriptor errors. It reports POLLNVAL for
//   closed descriptors and ignores negative ones. POLLHUP and POLLERR
//   are visible even when events is zero. Drain buffered bytes before
//   treating a hangup as EOF. select and pselect mark EOF readable.
//   A closed descriptor below nfds in a read or write set gives EBADF.
//   Nonempty exception sets fail with ENOSYS.
//   FD_SETSIZE is 1024. Use poll for larger sets. select leaves its
//   timeout unchanged, as POSIX permits. Linux updates time remaining.
//   Use a null pselect mask. Atomic signal-mask changes are unavailable.
//   Waits use browser timers and periodic checks, so deadlines can slip.
//
//   isatty reports 0 on stdin and 1 on stdout and stderr. fstat sees
//   stdin as a regular file. In a run with buffered input, lseek and even
//   write on fd 0 can succeed. Use stdin only as a byte stream. The console
//   decodes the two output streams separately as UTF-8 in one text panel.
//   No terminal line discipline, echo control, job control or terminal
//   signals from bytes. confstr(_CS_PATH) returns /bin:/usr/bin even
//   though there is no shell or installed command tree.
//
// Environment, time and host identity
//   getenv starts empty. setenv lasts one run. There is no privilege
//   transition. secure_getenv uses getenv. LC_CTYPE starts at C.
//   Use C.UTF-8 for multibyte input. Accepting a locale name does not
//   install its translations or collation tables. localtime at the Unix
//   epoch gives UTC. No host zone database or tzset. Wall and monotonic
//   clocks use browser time. No clock() CPU accounting or interval timers.
//   getrandom flags share one Web Crypto source. uname reports wasi /
//   (none) / wasm32. gethostname returns (none).
//
// Threads and cancellation
//   Browser workers share memory, descriptors and offsets. Scheduling,
//   CPU affinity and priorities are outside the program's control.
//   pthread cancellation is deferred only. Use pthread_testcancel in
//   compute loops. Blocking input, poll, select, pselect, pipe reads,
//   file-lock waits, sigwait, sleep, join and condition waits can observe
//   a request. No automatic check on every Linux cancellation point.
//   Without threads, pthread_create returns ENOTSUP and thrd_create
//   returns thrd_error. No pthread cancellation, pthread_exit or unnamed
//   POSIX semaphores in that mode. With threads, use sem_init with
//   pshared=0. No cross-process synchronization. Join before main returns.
//
// Unsupported operations and how they fail
//   No declaration in the SDK
//     Processes   fork _Fork vfork daemon execl execle execlp execv
//                 execve execvp execvpe fexecve popen pclose
//                 getppid getpgrp getpgid setpgid setpgrp getsid setsid
//                 gettid nice pause syscall
//     Identity    getgroups setuid seteuid
//                 setgid setegid setgroups setreuid setregid getresuid
//                 getresgid setresuid setresgid sethostname
//     Files       dup3 fchdir chroot chown fchown fchownat lchown lockf
//                 sync syncfs tempnam fallocate splice mkfifo mkfifoat
//                 mknod mknodat
//     Terminals   ttyname ttyname_r tcgetpgrp tcsetpgrp posix_openpt
//                 grantpt unlockpt ptsname
//     Clocks      clock_settime clock_getcpuclockid timer_create
//                 timer_settime timer_gettime timer_getoverrun timer_delete
//                 tzset getitimer setitimer settimeofday
//     Sockets     socket socketpair bind listen connect getsockname
//                 getpeername sendto recvfrom sendmsg recvmsg setsockopt
//                 sockatmark
//     Scheduling  pthread_getschedparam pthread_setschedparam
//                 pthread_attr_getschedparam pthread_attr_setschedparam
//                 sched_get_priority_max sched_get_priority_min
//                 sched_getparam sched_getscheduler sched_rr_get_interval
//                 sched_setparam sched_setscheduler sched_getcpu
//                 sched_getaffinity sched_setaffinity
//     Math        sinpi cospi tanpi asinpi acospi atanpi atan2pi exp2m1
//                 exp10m1 log2p1 log10p1 fromfp ufromfp fromfpx ufromfpx
//                 fegetmode fesetmode feenableexcept fedisableexcept
//
//   Rejected by Clang even when taking an address
//     cuserid ualarm ppoll sendmmsg recvmmsg pthread_getaffinity_np
//     pthread_setaffinity_np
//
//   Missing imports after successful compilation
//     Host        system clock getlogin getlogin_r ctermid sysinfo
//                 dlopen dlclose dlerror dlsym getifaddrs freeifaddrs
//     Jumps       sigsetjmp siglongjmp
//     IPC         eventfd eventfd_read eventfd_write sem_open sem_close
//                 sem_unlink mq_open mq_close mq_notify mq_getattr
//                 mq_setattr mq_unlink mq_receive mq_send mq_timedreceive
//                 mq_timedsend
//     Threads     pthread_atfork pthread_attr_getinheritsched
//                 pthread_attr_setinheritsched pthread_attr_getschedpolicy
//                 pthread_attr_setschedpolicy pthread_attr_getscope
//                 pthread_attr_setscope pthread_getconcurrency
//                 pthread_setconcurrency pthread_getcpuclockid
//                 pthread_setschedprio pthread_mutex_setprioceiling
//                 pthread_mutexattr_getprioceiling
//                 pthread_mutexattr_setprioceiling
//
//   Runtime failures
//     IP text parsing and byte order conversions run locally. No socket
//     transport, network interfaces or host DNS. accept, accept4, send,
//     recv and shutdown on standard descriptors stop the program with
//     "sockets not supported". getsockopt on stdin gives ENOTSOCK.
//     A manual entry or successful include alone cannot prove support.
//
// Platform
//   Clang compiles one source file with -O0, debug information and _GNU_SOURCE.
//   Supported POSIX functions such as getline need no extra feature macro.
//   Pointers, size_t, int and long are 32 bits. long long is 64 bits.
//   Both builds enable SIMD128, AddressSanitizer and UndefinedBehaviorSanitizer.
//   This reference targets C23, the default. The toolbar also offers C99,
//   C11, C17 and a C2y preview. In older modes, copy the includes you need.
//
// Arguments, streams and files
//   Use int main(int argc, char **argv). argv[0] is "program.wasm".
//   The Arguments field supplies UTF-8 strings. Empty arguments are valid.
//   The editor sends UTF-8 to stdin and adds one newline per submission.
//   Flush a prompt before reading. Without interactive input, reads return EOF.
//   The working directory starts at / with /tmp available. The environment
//   starts empty. Each language has its own files. Use #include "path.h"
//   for a local header. Only main is compiled as a translation unit.
//   Virtual file contents have a separate 512 MiB quota. The editor saves
//   up to 5 MiB of base64 file data locally, subject to browser storage quotas.
//   Programs have no access to host files, network sockets, subprocesses or host signals.
//
// Program memory
//   At startup the runner tries a 512 MiB RAM limit, then 256 MiB and 128 MiB if
//   reservation fails. Once user code starts, the runner never retries it.
//   Main has a 32 MiB stack at every limit. Each child defaults to 2 MiB.
//   Threaded runs reserve a separate 2 MiB signal stack before main.
//   The signal worker uses none of the configured child slots.
//   Stacks and the shared heap use the same linear memory. Each configured
//   child slot reserves another 128 KiB even when idle. AddressSanitizer
//   reserves 1/8 of the limit plus 6 MiB. Freed user blocks stay quarantined
//   until exit. With eight default children, the heap, globals and other data
//   have at most 391, 167 or 55 MiB at the three limits respectively.
//
// Browser runner
//   Threads and interactive stdin require cross-origin isolation and shared
//   Wasm memory. Configure 0 to 64 child workers. Zero disables threading.
//   CPU queries report the configured child limit (8 by default), excluding
//   main. Busy workers still count. Single-threaded builds report 1.
//   A spawn can fail earlier if memory is low. Join workers before main exits.
//   The runner checks some lock errors and deadlocks. It cannot detect data races.
//   One job runs at a time. Interrupt sends SIGINT. Force kill sends SIGKILL
//   directly from the page, even if a handler is stuck. It ends the program
//   and its threads, drops unsaved file changes and keeps cached builds.
//   Compile shows the original build time on a cache hit. Run includes time
//   waiting for input. Both times appear on the Build and Output tabs.
//   There is no compile or run deadline and no fixed stdin or output size cap.
//   Queued input and displayed output consume browser memory.
//   Up to 8 builds share a 24 MiB cache. Changing the language standard
//   or project files requires a matching build. Arguments and stdin can change.
//   The compiler worker expires after 5 idle minutes by default.

#ifndef PLAYGROUND_HEADERS_H
#define PLAYGROUND_HEADERS_H

// Input, output and memory

#include <stdio.h>
// Console and streams
//   printf, fprintf, vprintf, vfprintf, puts, fputs, putchar, putc, fputc
//   scanf, fscanf, vscanf, vfscanf, getchar, getc, fgetc, ungetc, fgets, getline, getdelim
//   sprintf, snprintf, asprintf, vsprintf, vsnprintf, sscanf, vsscanf
// Use %Lf for long double, including with snprintf and sscanf.
// Binary output accepts %b and %B. For binary input use %b.
// Virtual files and memory streams
//   fopen, fdopen, fmemopen, open_memstream, fileno, fread, fwrite, fflush, fclose
//   fseek, fseeko, ftell, ftello, fgetpos, fsetpos, rewind, feof, ferror, clearerr
//   setbuf, setvbuf, rename, renameat, remove, dprintf, getc_unlocked
// freopen, setbuffer, setlinebuf, getw, putw, fgetln, fopencookie, vasprintf, vdprintf
// getchar_unlocked, putchar_unlocked, putc_unlocked, fgetc_unlocked, fputc_unlocked
// fgets_unlocked, fputs_unlocked, fread_unlocked, fwrite_unlocked, fflush_unlocked
// feof_unlocked, ferror_unlocked, clearerr_unlocked, fileno_unlocked
// perror
// tmpfile, tmpnam
// Temporary files use the virtual directory. tmpfile removes its name on open.
// No popen or pclose.
// Threaded builds only
//   flockfile, ftrylockfile, funlockfile

#include <stdarg.h>
// va_start, va_arg, va_copy, va_end

#include <stdlib.h>
// malloc, calloc, realloc, reallocarray, aligned_alloc, posix_memalign, free
// free_sized, free_aligned_sized, strfromd, strfromf, strfroml
// Use the original allocation size and alignment. The runtime trusts these arguments.
// Floating conversions accept a single conversion with optional precision.
// Integer parsing with base 0 or 2 accepts 0b and 0B prefixes.
// atoi, atol, atoll, atof, strtol, strtoul, strtoll, strtoull, strtof, strtod, strtold
// abs, labs, llabs, div, ldiv, lldiv, qsort, bsearch
// qsort_r, strtonum
// Pass context last to qsort_r and to its three-argument comparator.
// Use strtonum(text, min, max, &error) for decimal input.
// Check error even when the result is zero. It is null on success.
// rand, srand, random, srandom, arc4random, arc4random_buf, arc4random_uniform
// mbstowcs, wcstombs
// mblen, mbtowc, wctomb, strtod_l, strtof_l, strtold_l, a64l, l64a, ecvt, fcvt, gcvt, getsubopt
// rand_r, initstate, setstate, drand48, srand48, erand48, lrand48, mrand48
// nrand48, jrand48, seed48, lcong48
// atexit, exit, at_quick_exit, quick_exit, _Exit
// mkstemp, mkostemp, mkstemps, mkostemps, mkdtemp, mktemp
// Use a writable template ending in XXXXXX before any suffix.
// Prefer mkstemp for exclusive creation. Neither mktemp nor tmpnam reserves a name.
// realpath resolves existing virtual paths and follows symbolic links.
// No shell commands with system.
// Program-local environment, initially empty
//   getenv, secure_getenv, setenv, putenv, unsetenv
// clearenv

#include <malloc.h>
// malloc_usable_size
// Reports the requested size of a live allocation and zero for a null pointer.

#include <alloca.h>
// alloca

#include <assert.h>
// assert

#include <setjmp.h>
// setjmp, longjmp
// Jump only to a live frame in the same thread. The signal mask stays unchanged.
// In C++, never jump across a nontrivial destructor.

#include <errno.h>
// errno and error codes such as EINVAL, ERANGE, EBADF and ENOTDIR

// Program signals

#include <signal.h>
// signal, raise, sigaction, SIG_DFL, SIG_IGN, SIG_ERR
//   SIGHUP, SIGINT, SIGQUIT, SIGABRT, SIGUSR1, SIGUSR2, SIGALRM, SIGTERM
//   SIGKILL always ends the run. Registering it or an unsupported signal
//   with signal returns SIG_ERR and sets errno to EINVAL.
//   Invalid sigaction numbers or flags give -1 with EINVAL. Use flags
//   0 or SA_RESTART. Handler masks defer nested raises on this thread.
// sigemptyset, sigfillset, sigaddset, sigdelset, sigismember
// sigprocmask, pthread_sigmask, sigpending, sigwait
//   Each thread has its own mask. Block before creating children if you
//   want every thread to block a signal. sigwait consumes one pending bit.
//   An unblocked raise runs on the caller. Menu signals and alarms use
//   one worker. Sleeping in a handler delays the next external handler.
//   A handler cannot interrupt another thread's read. Use lock-free atomics.
//   In single-threaded builds, sigwait can only take a pending signal.
//   Try Examples > I/O > Catch a signal.

// Strings and character conversion

#include <string.h>
// strsignal
// memcpy, memmove, memset, memcmp, memchr, memrchr, memmem
// memset_explicit
// strnstr, strdupa
// Use strnstr(text, needle, limit) to bound the search in bytes.
// Use strdupa only for small strings. The copy lives on the caller's stack.
// strlen, strnlen, strcpy, strncpy, strlcpy, strcat, strncat, strlcat, strdup, strndup
// strcmp, strncmp, strcoll, strxfrm, strchr, strrchr, strstr, strcasestr, strpbrk
// strspn, strcspn, strtok, strtok_r, strsep, strerror
// explicit_bzero, memccpy, mempcpy, stpcpy, stpncpy, strchrnul, strverscmp
// strcoll_l, strxfrm_l, strerror_l, strerror_r

#include <strings.h>
// strcasecmp, strncasecmp, bcopy, bzero, bcmp, ffs
// ffsl, ffsll, index, rindex, strcasecmp_l, strncasecmp_l

#include <ctype.h>
// isalnum, isalpha, isblank, iscntrl, isdigit, isgraph, islower, isprint, ispunct
// isspace, isupper, isxdigit, tolower, toupper
// isascii, toascii, isalnum_l, isalpha_l, isblank_l, iscntrl_l, isdigit_l, isgraph_l
// islower_l, isprint_l, ispunct_l, isspace_l, isupper_l, isxdigit_l, tolower_l, toupper_l

#include <locale.h>
// setlocale, localeconv in the C locale
// newlocale, duplocale, uselocale, freelocale with the C locale

#include <langinfo.h>
// nl_langinfo(CODESET)
// nl_langinfo_l

#include <monetary.h>
// strfmon, strfmon_l with the C locale

#include <iconv.h>
// iconv_open, iconv, iconv_close for ASCII to UTF-8 conversion

#include <wchar.h>
// wcslen, wcscpy, wcscat, wcscmp, wcsncmp, wcschr, wcsstr, swprintf, wcstol, wcstod
// mbrtowc, wcrtomb, mbrlen, mbsinit, btowc, wctob in the C locale
// mbsnrtowcs, mbsrtowcs, wcsnrtombs, wcsrtombs, wmemchr, wmemcmp, wmemcpy, wmemmove, wmemset
// wcslcpy, wcslcat, wmempcpy
// Give wcslcpy and wcslcat the total capacity in wide characters.
// A result at least as large as the capacity means truncation.
// Use wmempcpy to copy a count of wide characters and get the end pointer.
// wcpcpy, wcpncpy, wcsncpy, wcsncat, wcsnlen, wcsdup, wcstok, wcspbrk, wcsrchr, wcswcs
// wcscspn, wcsspn, wcscasecmp, wcsncasecmp, wcscoll, wcsxfrm, wcwidth, wcswidth
// wcscasecmp_l, wcsncasecmp_l, wcscoll_l, wcsxfrm_l, wcsftime, wcsftime_l
// wcstof, wcstold, wcstoll, wcstoul, wcstoull, open_wmemstream, fwide, ungetwc
// fgetwc, fgetws, fputwc, fputws, getwc, getwchar, putwc, putwchar
// fgetwc_unlocked, fgetws_unlocked, fputwc_unlocked, fputws_unlocked
// getwc_unlocked, getwchar_unlocked, putwc_unlocked, putwchar_unlocked
// wprintf, wscanf, fwprintf, fwscanf, swscanf, vfwprintf, vfwscanf, vswprintf, vswscanf, vwprintf, vwscanf

#include <wctype.h>
// iswalnum, iswalpha, iswblank, iswcntrl, iswdigit, iswgraph, iswlower, iswprint
// iswpunct, iswspace, iswupper, iswxdigit, towlower, towupper, wctype, iswctype
// towctrans, wctrans, wctrans_l, towctrans_l, wctype_l, iswctype_l, towlower_l, towupper_l
// iswalnum_l, iswalpha_l, iswblank_l, iswcntrl_l, iswdigit_l, iswgraph_l, iswlower_l
// iswprint_l, iswpunct_l, iswspace_l, iswupper_l, iswxdigit_l

#include <uchar.h>
// mbrtoc16, c16rtomb, mbrtoc32, c32rtomb for ASCII round trips
// mbrtoc8, c8rtomb
// Use the C.UTF-8 locale for UTF-8 input and one mbstate_t per conversion stream.

#include <regex.h>
// regcomp, regexec, regerror, regfree

#include <fnmatch.h>
// fnmatch

// Numbers and object layout

#include <stddef.h>
// size_t, offsetof, NULL

#include <stdint.h>
// uint8_t, uint16_t, uint32_t, uint64_t, uintptr_t

#include <limits.h>
// INT_MAX is 2147483647 on wasm32.

#include <float.h>
// FLT_MAX

// C23 compatibility headers
// <stdbool.h>, <stdalign.h>, <stdnoreturn.h> and <iso646.h> are available.
// Use bool, true, false, alignas, alignof and [[noreturn]] in new C23 code.
// <tgmath.h> provides type-generic math macros. Include it only when needed
// because it changes how names such as sqrt are expanded.

#include <inttypes.h>
// imaxabs, imaxdiv, strtoimax, strtoumax, PRIu32
// wcstoimax, wcstoumax

#include <stdckdint.h>
// ckd_add, ckd_sub, ckd_mul

#include <stdbit.h>
// stdc_leading_zeros, stdc_leading_ones, stdc_trailing_zeros, stdc_trailing_ones
// stdc_first_leading_zero, stdc_first_leading_one, stdc_first_trailing_zero, stdc_first_trailing_one
// stdc_count_zeros, stdc_count_ones, stdc_has_single_bit, stdc_bit_width, stdc_bit_floor, stdc_bit_ceil
// These macros accept the five standard unsigned integer types.
// Function suffixes are _uc, _us, _ui, _ul and _ull. No _BitInt dispatch.
// The native byte order is little endian (__STDC_ENDIAN_LITTLE__).

#include <math.h>
// Each function in this group also ran with its f and l suffixes.
//   acos, asin, atan, atan2, cos, sin, tan, acosh, asinh, atanh, cosh, sinh, tanh
//   exp, exp2, expm1, log, log10, log1p, log2, logb, ldexp, scalbn, scalbln
//   sqrt, cbrt, pow, hypot, fabs, fma, fmin, fmax, fdim, copysign, nextafter
//   ceil, floor, nearbyint, rint, round, trunc, fmod, remainder, erf, erfc, tgamma, lgamma
// Additional functions and classification macros
// roundeven, roundevenf, roundevenl, logp1, logp1f, logp1l
// fminimum, fminimumf, fminimuml, fmaximum, fmaximumf, fmaximuml
// fminimum_num, fminimum_numf, fminimum_numl, fmaximum_num, fmaximum_numf, fmaximum_numl
// The _num forms ignore one NaN. Two NaNs give NaN.
// nextup, nextupf, nextupl, nextdown, nextdownf, nextdownl
// iszero, issubnormal
//   exp10, frexp, modf, remquo, ilogb, lrint, llrint, lround, llround
// exp10f, exp10l, frexpf, frexpl, modff, modfl, remquof, remquol, ilogbf, ilogbl
// lrintf, lrintl, llrintf, llrintl, lroundf, lroundl, llroundf, llroundl
// nan, nanf, nanl, nexttoward, nexttowardf, nexttowardl, pow10, pow10f, pow10l
// lgamma_r, lgammaf_r, lgammal_r, sincos, sincosf, sincosl
// j0, j0f, j1, j1f, jn, jnf, y0, y0f, y1, y1f, yn, ynf
// drem, dremf, finite, finitef, scalb, scalbf, significand, significandf
//   isfinite, isinf, isnan, isnormal, signbit, fpclassify
// isgreater, isgreaterequal, isless, islessequal, islessgreater, isunordered

#include <complex.h>
// Each function in this group also ran with its f and l suffixes.
// cabs, carg, creal, cimag, conj, cproj, cexp, clog, cpow, csqrt
// cacos, casin, catan, ccos, csin, ctan, cacosh, casinh, catanh, ccosh, csinh, ctanh

#include <fenv.h>
// fegetround, fesetround(FE_TONEAREST), fegetenv, fesetenv
// feclearexcept, fetestexcept with FE_ALL_EXCEPT equal to zero
// fegetexceptflag, fesetexceptflag, feholdexcept, feraiseexcept, feupdateenv
// These calls accept the empty mask. Floating-point exceptions are unavailable.

#include <search.h>
// lfind, lsearch, tsearch, tfind, tdelete
// twalk, tdestroy, hcreate, hsearch, hdestroy, hcreate_r, hsearch_r, hdestroy_r, insque, remque

// Virtual filesystem and local process information

#include <sys/types.h>
// off_t, ssize_t, mode_t

#include <fcntl.h>
// open, openat, creat, fcntl(fd, F_GETFL), posix_fadvise, posix_fallocate
// F_GETFL reads status flags. F_SETFL changes them for every duplicate.
// A second open has separate flags. Pipes accept O_NONBLOCK as a status flag.
// F_GETFD and F_SETFD manage the separate FD_CLOEXEC bit on each descriptor.
// F_DUPFD and F_DUPFD_CLOEXEC duplicate above or at a minimum descriptor.
// O_APPEND starts reads at offset zero. Each write appends at the current
//   end of the file, even after a seek. Reading an a+ stream starts at zero.
// Opening a directory for writing fails with EISDIR. Use O_RDONLY with O_DIRECTORY.
// A read-only file descriptor cannot resize a file. On such a descriptor
//   ftruncate sets errno to EINVAL and posix_fallocate returns EBADF.
// Use F_GETLK / F_SETLK / F_SETLKW for process-owned record locks.
// Closing any descriptor for the same file drops all process locks on it.
// F_OFD_GETLK / F_OFD_SETLK / F_OFD_SETLKW belong to an open description.
// Adjacent ranges with the same owner and type form one lock. A conflict
//   that would block in a single-threaded build returns EAGAIN.

#include <sys/file.h>
// flock
// LOCK_SH or LOCK_EX plus optional LOCK_NB. Release with LOCK_UN.
// Duplicates share this lock until the last close.

#include <unistd.h>
// alarm (seconds, threaded builds only)
// read, write, pread, pwrite, lseek, truncate, ftruncate, fsync, fdatasync, close, posix_close
// access, faccessat, getcwd, chdir, link, linkat, unlink, unlinkat, rmdir
// symlink, symlinkat, readlink, readlinkat
// getpid, getuid, geteuid, getgid, getegid, gethostid, getdtablesize
// Every thread sees virtual PID 42 and zero for user, group and host IDs.
// The descriptor limit is 4096, including slots already in use.
// gethostname, isatty, getpagesize, sysconf(_SC_NPROCESSORS_ONLN), sleep, usleep
// Both _SC_NPROCESSORS_ONLN and _SC_NPROCESSORS_CONF return the child worker limit.
// This excludes main and defaults to 8. Single-threaded builds report 1.
// swab, confstr(_CS_PATH), pathconf(_PC_NAME_MAX)
// fpathconf(_PC_NAME_MAX), _exit
// dup, dup2, pipe, pipe2
// Open, dup and pipe reuse the lowest free slots in a table of 4096.
// Exhaustion gives EMFILE. A failed pipe consumes no slots.
// Duplicates share offsets. Pipes hold 64 KiB. pipe2 accepts O_NONBLOCK and O_CLOEXEC.
// Check S_ISFIFO after fstat. Pipe seeks and allocation fail with ESPIPE.
// Changing a pipe's length with ftruncate fails with EINVAL.
// Writes up to 4096 bytes are atomic. Larger writes can be short.
// Nonblocking or single-threaded calls that would wait return EAGAIN.
// After the last reader closes, a write fails with EPIPE without SIGPIPE.
// No fork, exec or host process IDs. Links stay inside the virtual root.
// Path lookup follows at most 40 symbolic links.

#include <sys/uio.h>
// readv, writev, preadv, pwritev

#include <sys/stat.h>
// mkdir, mkdirat, stat, fstat, fstatat
// lstat, chmod, fchmod, fchmodat, futimens, utimensat
// umask
// Owner bits control opens and directory access. Open handles retain access.
// Hard links share contents, times and mode. No user or group database.

#include <sys/statvfs.h>
// statvfs, fstatvfs
// Virtual file contents have a separate 512 MiB quota.
// Open unlinked files count until closed. Browser memory may run out sooner.

#include <utime.h>
// utime

#include <dirent.h>
// opendir, fdopendir, dirfd, readdir, rewinddir, telldir, seekdir, closedir, scandir, alphasort
// getdents returns complete WASI dirent records padded to an 8-byte boundary.
// opendirat, fdclosedir, scandirat, versionsort

#include <glob.h>
// glob, globfree

#include <fts.h>
// fts_open, fts_read, fts_children, fts_set, fts_close with FTS_PHYSICAL | FTS_NOCHDIR

#include <ftw.h>
// nftw with FTW_PHYS

#include <libgen.h>
// basename, dirname

#include <getopt.h>
// getopt, getopt_long with a program-supplied argument array
// getopt_long_only

#include <sys/utsname.h>
// uname describes the virtual WASI environment.

// Time, random bytes and timer waits

#include <time.h>
// time, timespec_get(TIME_UTC), difftime, gmtime, gmtime_r, localtime, localtime_r
// timespec_getres(TIME_UTC)
// mktime, timegm, strftime, strptime, asctime, asctime_r, ctime, ctime_r
// strftime_l, getdate
// Set DATEMSK to a virtual file with one date format per line for getdate.
// clock_gettime, clock_getres, nanosleep, clock_nanosleep with CLOCK_MONOTONIC

#include <sys/time.h>
// gettimeofday, utimes, futimesat
// timeradd, timersub, timerclear, timerisset, timercmp
// These macros operate on timeval values. They do not schedule timers.

#include <sys/timeb.h>
// ftime

#include <sys/sysinfo.h>
// get_nprocs, get_nprocs_conf return the same CPU count as sysconf.
// Avoid get_phys_pages and get_avphys_pages. Both returned negative counts.

#include <sys/random.h>
// getentropy, getrandom
// All supported flags use the same WASI random source.

#include <poll.h>
// poll for input or output with an optional timeout
// A pipe reports POLLOUT with at least 4096 bytes free. Closing the
//   last reader adds POLLERR. Closing the last writer adds POLLHUP.
//   Once drained, the read end reports POLLHUP alone. POLLERR and
//   POLLHUP are reported even when events is zero. More than 4096
//   entries in one call gives EINVAL.

#include <sys/select.h>
// select, pselect for readable and writable descriptors or a timeout
// Use a null signal mask with pselect. Atomic mask changes are unavailable.
// FD_ZERO, FD_SET, FD_ISSET, FD_CLR
// FD_COPY

// Local address conversion and byte order

#include <netinet/in.h>
// in_addr, in6_addr, AF_INET, AF_INET6

#include <arpa/inet.h>
// inet_pton, inet_ntop, inet_aton, inet_addr, inet_ntoa, htons, ntohs, htonl, ntohl
// inet_network
// Avoid inet_lnaof, inet_netof and inet_makeaddr. Byte order was reversed for 127.0.0.1.

#include <endian.h>
// htobe16, htobe32, htobe64, be16toh, be32toh, be64toh
// htole16, htole32, htole64, le16toh, le32toh, le64toh

#include <byteswap.h>
// bswap_16, bswap_32, bswap_64

// Atomics, locks and worker threads

#include <stdatomic.h>
// atomic_load, atomic_store, atomic_exchange, atomic_compare_exchange_strong
// atomic_fetch_add, atomic_fetch_sub, atomic_fetch_or, atomic_fetch_and, atomic_fetch_xor
// atomic_load_explicit, atomic_store_explicit, atomic_fetch_add_explicit
// atomic_flag_test_and_set, atomic_flag_clear, atomic_thread_fence
// atomic_is_lock_free, atomic_signal_fence, atomic_compare_exchange_weak
// atomic_exchange_explicit, atomic_compare_exchange_strong_explicit, atomic_compare_exchange_weak_explicit
// atomic_fetch_sub_explicit, atomic_fetch_and_explicit, atomic_fetch_or_explicit, atomic_fetch_xor_explicit
// atomic_flag_test_and_set_explicit, atomic_flag_clear_explicit

#include <threads.h>
// thrd_current, thrd_equal, thrd_yield, thrd_sleep, call_once
// mtx_init, mtx_lock, mtx_trylock, mtx_unlock, mtx_destroy
// mtx_timedlock
// Use mtx_recursive to let the owner lock more than once in either build.
// Each successful acquisition needs its own unlock.
// cnd_init, cnd_signal, cnd_broadcast, cnd_destroy, tss_create, tss_set, tss_get, tss_delete
// Threaded builds only
//   thrd_create, thrd_join, thrd_detach, cnd_wait, cnd_timedwait
//   thrd_exit ends the calling thread. thrd_join receives its integer result.

#include <pthread.h>
// pthread_self, pthread_equal, pthread_once, pthread_getname_np, pthread_setname_np
// pthread_attr_init, pthread_attr_destroy, pthread_getattr_np, pthread_attr_getstack
// pthread_attr_getstacksize, pthread_attr_setstacksize
// pthread_attr_getdetachstate, pthread_attr_setdetachstate
// pthread_attr_getguardsize, pthread_attr_setguardsize
//   Guard size is 0. Setting it to 0 succeeds. Sizes 4096 and 65536 return EINVAL.
// pthread_getattr_default_np, pthread_setattr_default_np
// pthread_key_create, pthread_setspecific, pthread_getspecific, pthread_key_delete
// pthread_mutexattr_init, pthread_mutexattr_gettype, pthread_mutexattr_settype
// pthread_mutexattr_destroy, pthread_mutex_init, pthread_mutex_destroy
// pthread_mutex_lock, pthread_mutex_trylock, pthread_mutex_timedlock, pthread_mutex_unlock
// PTHREAD_MUTEX_RECURSIVE permits nested locks. For a held normal mutex,
//   pthread_mutex_trylock returns EBUSY. An owner locking an error-checking
//   mutex again gets EDEADLK. These rules apply in both build modes.
// pthread_cond_init, pthread_cond_signal, pthread_cond_broadcast, pthread_cond_destroy
// pthread_rwlock_init, pthread_rwlock_rdlock, pthread_rwlock_tryrdlock, pthread_rwlock_wrlock
// pthread_rwlock_trywrlock, pthread_rwlock_unlock, pthread_rwlock_destroy
// pthread_spin_init, pthread_spin_lock, pthread_spin_unlock, pthread_spin_destroy
// pthread_barrier_init, pthread_barrier_wait, pthread_barrier_destroy
// pthread_spin_trylock, pthread_rwlock_timedrdlock, pthread_rwlock_timedwrlock
// pthread_condattr_init, pthread_condattr_destroy, pthread_condattr_getpshared, pthread_condattr_setpshared
// pthread_mutexattr_getpshared, pthread_mutexattr_setpshared, pthread_mutexattr_getprotocol
// pthread_mutexattr_setprotocol, pthread_mutexattr_getrobust, pthread_mutexattr_setrobust
// pthread_barrierattr_init, pthread_barrierattr_destroy, pthread_barrierattr_getpshared, pthread_barrierattr_setpshared
// pthread_rwlockattr_init, pthread_rwlockattr_destroy, pthread_rwlockattr_getpshared, pthread_rwlockattr_setpshared
// Use process-private locks with the default protocol and robustness.
// pthread_condattr_setclock, pthread_condattr_getclock
// Use CLOCK_REALTIME or CLOCK_MONOTONIC when computing a deadline.
// Threaded builds only
//   pthread_create, pthread_join, pthread_cond_wait, pthread_cond_timedwait
//   pthread_timedjoin_np, pthread_tryjoin_np, pthread_detach
//   Use join for reliable cleanup. A detached stack may still be live at exit.
//   pthread_exit, pthread_cancel, pthread_testcancel
//   pthread_setcancelstate, pthread_setcanceltype, pthread_cleanup_push, pthread_cleanup_pop
//   Cancellation starts enabled and deferred. Sleep, stdin reads, sigwait,
//   condition waits, sem_wait and blocking joins can observe a request.
//   Use pthread_testcancel in compute loops. Mutex lock is not a cancellation point.
//   Cleanup handlers run last-in, first-out. Join receives PTHREAD_CANCELED.
//   Only PTHREAD_CANCEL_DEFERRED is supported. PTHREAD_CANCEL_ASYNCHRONOUS
//   is a compile error. Selecting it at runtime returns ENOTSUP.

#include <sched.h>
// sched_yield
// Gives the host a turn in threaded runs. No CPU affinity or priority controls.

// Clang defines _REENTRANT when the runner builds with -pthread. Both targets
// accept <semaphore.h>, but only the threaded runtime supplies these sem_*
// functions. Guard calls the same way. Defining the macro cannot enable threads.
#ifdef _REENTRANT
#include <semaphore.h>
// Unnamed semaphores shared within this program
//   sem_init, sem_post, sem_getvalue, sem_trywait, sem_wait, sem_destroy
//   sem_timedwait
#endif // _REENTRANT

// WebAssembly

#include <wasi/api.h>
// __wasi_random_get, __wasi_clock_time_get
// __wasi_args_sizes_get, __wasi_args_get, __wasi_environ_sizes_get, __wasi_environ_get
// __wasi_clock_res_get, __wasi_sched_yield, __wasi_fd_prestat_get, __wasi_fd_prestat_dir_name
// __wasi_fd_fdstat_get, __wasi_fd_fdstat_set_flags, __wasi_fd_advise
// __wasi_fd_allocate, __wasi_fd_filestat_get
// __wasi_fd_filestat_set_size, __wasi_fd_tell, __wasi_fd_seek, __wasi_fd_read, __wasi_fd_write
// __wasi_fd_pread, __wasi_fd_pwrite, __wasi_fd_readdir, __wasi_fd_sync, __wasi_fd_datasync
// __wasi_fd_close, __wasi_path_create_directory, __wasi_path_remove_directory
// __wasi_path_open, __wasi_path_filestat_get, __wasi_path_link, __wasi_path_rename
// __wasi_path_unlink_file, __wasi_path_symlink, __wasi_path_readlink
// __wasi_fd_filestat_set_times, __wasi_path_filestat_set_times

#include <wasm_simd128.h>
// Baseline SIMD128 is enabled throughout the program. No target attribute needed.
// Append a suffix to the prefix above it. For example, wasm_i32x4_add.
// wasm_v128_
//   load, load8_splat, load16_splat, load32_splat, load64_splat, load32_zero, load64_zero
//   load8_lane, load16_lane, load32_lane, load64_lane, store, store8_lane, store16_lane
//   store32_lane, store64_lane, not, and, or, xor, andnot, any_true, bitselect
// wasm_i16x8_
//   load8x8, make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt
//   le, ge, abs, neg, all_true, bitmask, shl, shr, add, add_sat, sub, sub_sat, mul, min
//   max, narrow_i32x4, extend_low_i8x16, extend_high_i8x16, extadd_pairwise_i8x16
//   extmul_low_i8x16, extmul_high_i8x16, q15mulr_sat, shuffle
// wasm_u16x8_
//   load8x8, make, const, const_splat, splat, extract_lane, replace_lane, lt, gt, le, ge
//   shr, add_sat, sub_sat, min, max, avgr, narrow_i32x4, extend_low_u8x16
//   extend_high_u8x16, extadd_pairwise_u8x16, extmul_low_u8x16, extmul_high_u8x16
// wasm_i32x4_
//   load16x4, make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt
//   le, ge, abs, neg, all_true, bitmask, shl, shr, add, sub, mul, min, max, dot_i16x8
//   trunc_sat_f32x4, trunc_sat_f64x2_zero, extend_low_i16x8, extend_high_i16x8
//   extadd_pairwise_i16x8, extmul_low_i16x8, extmul_high_i16x8, shuffle
// wasm_u32x4_
//   load16x4, make, const, const_splat, splat, extract_lane, replace_lane, lt, gt, le, ge
//   shr, min, max, trunc_sat_f32x4, trunc_sat_f64x2_zero, extend_low_u16x8
//   extend_high_u16x8, extadd_pairwise_u16x8, extmul_low_u16x8, extmul_high_u16x8
// wasm_i64x2_
//   load32x2, make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt
//   le, ge, abs, neg, all_true, bitmask, shl, shr, add, sub, mul, extend_low_i32x4
//   extend_high_i32x4, extmul_low_i32x4, extmul_high_i32x4, shuffle
// wasm_u64x2_
//   load32x2, make, const, const_splat, splat, extract_lane, replace_lane, shr
//   extend_low_u32x4, extend_high_u32x4, extmul_low_u32x4, extmul_high_u32x4
// wasm_i8x16_
//   make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt, le, ge
//   abs, neg, all_true, bitmask, popcnt, shl, shr, add, add_sat, sub, sub_sat, min, max
//   swizzle, narrow_i16x8, shuffle
// wasm_u8x16_
//   make, const, const_splat, splat, extract_lane, replace_lane, lt, gt, le, ge, shr
//   add_sat, sub_sat, min, max, avgr, narrow_i16x8
// wasm_f32x4_
//   make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt, le, ge
//   abs, neg, sqrt, ceil, floor, trunc, nearest, add, sub, mul, div, min, max, pmin, pmax
//   convert_i32x4, convert_u32x4, demote_f64x2_zero
// wasm_f64x2_
//   make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt, le, ge
//   abs, neg, sqrt, ceil, floor, trunc, nearest, add, sub, mul, div, min, max, pmin, pmax
//   convert_low_i32x4, convert_low_u32x4, promote_low_f32x4

#endif // PLAYGROUND_HEADERS_H

#ifdef PLAYGROUND_HEADERS_H
int main(void) { return 0; }
#endif
`,
);

add(
  "cpp",
  "Headers",
  "Supports",
  null,
  String.raw`// C++23 in the WebAssembly playground (Clang 22.1.6, wasm32 WASI)
// Find the type or function you need and copy its #include into your program.
// The notes describe supported uses. Some overloads may have additional limits.
//
// Linux comparison   |   x86-64 glibc (LP64)  ->  this playground
//   This is WASI libc (SDK 31) with playground extensions. _GNU_SOURCE
//   enables selected declarations. There is no Linux kernel or glibc here.
//   The notes below cover tested cases. Search by header for working calls.
//
//   Data layout           Linux x86-64     Wasm32
//   pointer, long, size_t 8 bytes          4 bytes
//   int, wchar_t          4 bytes          4 bytes
//   time_t, off_t         8 bytes          8 bytes
//   long double           16 bytes         16 bytes
//   LDBL_MANT_DIG         64 bits          113 bits
//   EINVAL                22               28
//   ENOENT                2                44
//   ENOTSUP               95               58
//   Compare symbolic error names. Avoid sharing raw structs between targets.
//   Only FE_TONEAREST is available. FE_ALL_EXCEPT is zero. No floating-point
//   exception flags or directed rounding. A Wasm trap ends the run.
//
//   Supported with different behavior
//   The sections below distinguish POSIX rules, Linux-specific behavior
//   and limits of this runtime. They cover known differences in the
//   default SDK. Search for a function or its header for more examples.
//   For the full list of tested failures, find Unsupported operations.
//
// Signals and termination
//   On Linux, an eligible program thread can pause to run a handler.
//   With threads enabled here, one dedicated worker handles menu signals
//   and alarms. If a handler sleeps, the next one on that worker waits.
//   Main and children keep their own stacks and thread-local state.
//   The handler cannot break another thread out of read, poll or a lock.
//   SA_RESTART is the only accepted action flag. Clearing it does not
//   cause EINTR in those other threads. Use a lock-free atomic flag and
//   move slow work into the main loop. Force kill bypasses the worker.
//
//   Catchable signals are SIGHUP, SIGINT, SIGQUIT, SIGABRT, SIGUSR1,
//   SIGUSR2, SIGALRM and SIGTERM. SIGKILL cannot be blocked or caught.
//   The default action ends the run without a core dump. There are no
//   host signals, queued real-time events, siginfo or alternate stacks.
//   A trap or fatal sanitizer report cannot be caught with a signal
//   handler. Leak warnings can miss leaks or report false positives.
//   They preserve the program's exit code. No ThreadSanitizer or
//   MemorySanitizer. Only user code gets the compiler's runtime checks.
//
//   An unblocked std::raise runs on the caller. A blocked one stays
//   pending there. A handler can overlap a raise from another thread. Children
//   inherit the creator's mask. External delivery can proceed as soon as
//   any program thread allows it. Repeated sends of a pending signal
//   merge. Block it before creating children to receive it with sigwait.
//   Use a nonempty set of blocked signals. Invalid sets give EINVAL.
//   One alarm per run uses whole seconds. A new alarm replaces the old
//   one. Without threads, alarm returns 0 with ENOTSUP and sigwait gives
//   ENOTSUP unless a matching signal is already pending. Only Force kill
//   is available externally in that mode.
//
// Library results
//   With _GNU_SOURCE, glibc strerror_r returns a char pointer. Here it
//   returns an int. On success it writes to your buffer and returns 0.
//   A null void pointer printed with %p gives (nil) on glibc and 0 here.
//   After srand(1), the first rand() is 1804289383 on glibc and 0 here.
//   A fixed seed does not guarantee the same sequence across libraries.
//   malloc_usable_size reports the requested bytes for a live tracked block,
//   even where glibc might report allocator padding. No native mmap.
//   getpagesize returns 65536, the size of one Wasm page. No page guards,
//   memory protection or shared mappings with another program.
//
// Partially supported
// Paths, ownership and storage
//   Each language starts at / in its own tree. There are no mounts,
//   host devices or /proc. Paths are decoded as UTF-8. Invalid byte
//   sequences can become the same replacement character. Use valid UTF-8.
//   A component can use 255 bytes and a symlink target 4095 bytes.
//   A lookup follows up to 40 links. Absolute targets restart at /.
//   Use real directory names in includes through linked directories.
//   An empty symlink target fails with ENOENT. A zero-sized buffer
//   for readlink or readlinkat fails with EINVAL.
//
//   All threads share the working directory. getcwd and subsequent
//   relative opens follow a rename of that directory or an ancestor.
//   Removing it makes getcwd fail with ENOENT. Change to an absolute
//   path to resume. Synchronize renames with other threads using paths.
//   O_CREAT | O_DIRECTORY fails with EINVAL as on Linux 6.4+.
//   Use mkdir and then open with O_DIRECTORY.
//
//   Creation uses the requested mode and umask (initially 0022).
//   Only the virtual owner's bits control access. There are no other
//   users, groups, ACLs, privilege changes or sticky-directory checks.
//   Existing open files retain access after chmod. st_uid and st_gid are
//   zero placeholders. st_blksize is 4096. st_blocks counts eight
//   512-byte units per started 4 KiB of a regular file, including holes.
//   Other node types report zero blocks. These are estimates. Quota
//   still counts file bytes and link targets, without rounding.
//   A linked directory has two links plus one per child directory.
//   Size follows Linux tmpfs (20 bytes per entry including . and ..).
//   Hard links share data and metadata. Inode numbers can change across runs.
//   Explicit representable times preserve nanoseconds. Automatic updates
//   use millisecond wall time. A nonzero read request updates atime even
//   at EOF. Empty reads leave it alone. Successful truncation updates
//   mtime and ctime even when the file length stays the same.
//   tmpfile and tmpnam use .tmp-XXXXXX names in the working directory.
//   tmpfile immediately unlinks its file. tmpnam only proposes a name.
//
//   Files occupy memory through their logical end, including holes.
//   Hard links share storage. Open unlinked files still use the quota.
//   statvfs counts bytes with a block size of 1. fsync and fdatasync
//   cannot make data durable. The page receives a snapshot on return
//   or a reported program fault. Signal termination and Force kill discard
//   pending edits. A failed build never starts a run. Browser tabs do
//   not synchronize their copies.
//
// File offsets and flags
//   An O_RDWR | O_APPEND file starts reading at zero. Sequential writes
//   go to the current end. POSIX pwrite honors its explicit offset here.
//   For "abc", writing "X" at 0 gives "Xbc". Linux with O_APPEND gives
//   "abcX". Use a separate open without O_APPEND for portable updates.
//   Zero-byte positional writes leave writable regular files unchanged,
//   even beyond EOF. posix_fallocate requires a positive length and
//   returns EINVAL for an empty range without growing the file.
//   posix_fadvise validates the hint but has no backing disk to tune.
//   Invalid advice returns EINVAL. Advising a pipe returns ESPIPE.
//
//   Opens, dup and pipes share 4096 slots including 0, 1, 2 and the
//   preopened directory at 3. Keep fd 3 open for path operations.
//   sysconf(_SC_OPEN_MAX) reports the full 4096 slots, including 0 to 3.
//   F_SETFL changes O_APPEND on files and O_NONBLOCK on files and pipes.
//   Separate opens are independent. Duplicates share these flags.
//   Unsupported changes such as adding O_SYNC give ENOTSUP.
//   F_GETFD and F_SETFD read and change FD_CLOEXEC per descriptor.
//   Closed descriptors give EBADF. O_CLOEXEC sets the bit at open or
//   pipe2 time. There is no exec here, so the bit has no further effect.
//   F_DUPFD and F_DUPFD_CLOEXEC use the first free slot at or above the
//   supplied minimum (0 to 4095). Only the latter sets FD_CLOEXEC.
//   dup and dup2 clear the new bit. dup2(fd,fd) preserves it.
//
// Locks and pipes
//   Advisory locks only coordinate opens in this run. flock and record
//   locks are independent. A close on the file releases the run's POSIX
//   record locks. flock and F_OFD_* locks last until the last duplicate
//   closes. F_GETLK reports 1 for the run and -1 for an open-description
//   owner. No kernel deadlock detection. A blocking conflict without
//   threads gives EAGAIN. flock on directories or pipes gives EBADF.
//
//   Each pipe holds 64 KiB. Writes up to 4096 bytes are atomic.
//   pathconf and fpathconf report 4096 for _PC_PIPE_BUF.
//   A call that would wait returns EAGAIN without threads or in
//   nonblocking mode. A write with no readers gives EPIPE without SIGPIPE.
//   Both ends share one FIFO inode with initial mode 0600 and size zero.
//   fchmod and futimens update both ends. Both fsync and fdatasync
//   fail with EINVAL on either end. Neither operation drains the pipe.
//   FIONREAD counts queued bytes on stdin or either end of a pipe.
//   FIONBIO can change a pipe's blocking mode. On stdin it gives ENOTSUP.
//
// Readiness and terminals
//   Use poll for individual descriptor errors. It reports POLLNVAL for
//   closed descriptors and ignores negative ones. POLLHUP and POLLERR
//   are visible even when events is zero. Drain buffered bytes before
//   treating a hangup as EOF. select and pselect mark EOF readable.
//   A closed descriptor below nfds in a read or write set gives EBADF.
//   Nonempty exception sets fail with ENOSYS.
//   FD_SETSIZE is 1024. Use poll for larger sets. select leaves its
//   timeout unchanged, as POSIX permits. Linux updates time remaining.
//   Use a null pselect mask. Atomic signal-mask changes are unavailable.
//   Waits use browser timers and periodic checks, so deadlines can slip.
//
//   isatty reports 0 on stdin and 1 on stdout and stderr. fstat sees
//   stdin as a regular file. In a run with buffered input, lseek and even
//   write on fd 0 can succeed. Use stdin only as a byte stream. The console
//   decodes the two output streams separately as UTF-8 in one text panel.
//   No terminal line discipline, echo control, job control or terminal
//   signals from bytes. confstr(_CS_PATH) returns /bin:/usr/bin even
//   though there is no shell or installed command tree.
//
// Environment, time and host identity
//   getenv starts empty. setenv lasts one run. There is no privilege
//   transition. secure_getenv uses getenv. LC_CTYPE starts at C.
//   Use C.UTF-8 for multibyte input. Accepting a locale name does not
//   install its translations or collation tables. localtime at the Unix
//   epoch gives UTC. No host zone database or tzset. Wall and monotonic
//   clocks use browser time. No clock() CPU accounting or interval timers.
//   getrandom flags share one Web Crypto source. uname reports wasi /
//   (none) / wasm32. gethostname returns (none).
//
// Threads and cancellation
//   Browser workers share memory, descriptors and offsets. Scheduling,
//   CPU affinity and priorities are outside the program's control.
//   pthread cancellation is deferred only. Use pthread_testcancel in
//   compute loops. Blocking input, poll, select, pselect, pipe reads,
//   file-lock waits, sigwait, sleep, join and condition waits can observe
//   a request. No automatic check on every Linux cancellation point.
//   Without threads, pthread_create returns ENOTSUP and thrd_create
//   returns thrd_error. No pthread cancellation, pthread_exit or unnamed
//   POSIX semaphores in that mode. With threads, use sem_init with
//   pshared=0. No cross-process synchronization. Join before main returns.
//
// Unsupported operations and how they fail
//   No declaration in the SDK
//     Processes   fork _Fork vfork daemon execl execle execlp execv
//                 execve execvp execvpe fexecve popen pclose
//                 getppid getpgrp getpgid setpgid setpgrp getsid setsid
//                 gettid nice pause syscall
//     Identity    getgroups setuid seteuid
//                 setgid setegid setgroups setreuid setregid getresuid
//                 getresgid setresuid setresgid sethostname
//     Files       dup3 fchdir chroot chown fchown fchownat lchown lockf
//                 sync syncfs tempnam fallocate splice mkfifo mkfifoat
//                 mknod mknodat
//     Terminals   ttyname ttyname_r tcgetpgrp tcsetpgrp posix_openpt
//                 grantpt unlockpt ptsname
//     Clocks      clock_settime clock_getcpuclockid timer_create
//                 timer_settime timer_gettime timer_getoverrun timer_delete
//                 tzset getitimer setitimer settimeofday
//     Sockets     socket socketpair bind listen connect getsockname
//                 getpeername sendto recvfrom sendmsg recvmsg setsockopt
//                 sockatmark
//     Scheduling  pthread_getschedparam pthread_setschedparam
//                 pthread_attr_getschedparam pthread_attr_setschedparam
//                 sched_get_priority_max sched_get_priority_min
//                 sched_getparam sched_getscheduler sched_rr_get_interval
//                 sched_setparam sched_setscheduler sched_getcpu
//                 sched_getaffinity sched_setaffinity
//     Math        sinpi cospi tanpi asinpi acospi atanpi atan2pi exp2m1
//                 exp10m1 log2p1 log10p1 fromfp ufromfp fromfpx ufromfpx
//                 fegetmode fesetmode feenableexcept fedisableexcept
//
//   Rejected by Clang even when taking an address
//     cuserid ualarm ppoll sendmmsg recvmmsg pthread_getaffinity_np
//     pthread_setaffinity_np
//
//   Missing imports after successful compilation
//     Host        system clock getlogin getlogin_r ctermid sysinfo
//                 dlopen dlclose dlerror dlsym getifaddrs freeifaddrs
//     Jumps       sigsetjmp siglongjmp
//     IPC         eventfd eventfd_read eventfd_write sem_open sem_close
//                 sem_unlink mq_open mq_close mq_notify mq_getattr
//                 mq_setattr mq_unlink mq_receive mq_send mq_timedreceive
//                 mq_timedsend
//     Threads     pthread_atfork pthread_attr_getinheritsched
//                 pthread_attr_setinheritsched pthread_attr_getschedpolicy
//                 pthread_attr_setschedpolicy pthread_attr_getscope
//                 pthread_attr_setscope pthread_getconcurrency
//                 pthread_setconcurrency pthread_getcpuclockid
//                 pthread_setschedprio pthread_mutex_setprioceiling
//                 pthread_mutexattr_getprioceiling
//                 pthread_mutexattr_setprioceiling
//
//   Runtime failures
//     IP text parsing and byte order conversions run locally. No socket
//     transport, network interfaces or host DNS. accept, accept4, send,
//     recv and shutdown on standard descriptors stop the program with
//     "sockets not supported". getsockopt on stdin gives ENOTSOCK.
//     A manual entry or successful include alone cannot prove support.
//
// C++ library behavior
//   The same limits apply through LLVM libc++ and libc++abi. A Linux
//   build can use a different C++ library and ABI. Keep serialized data
//   independent of object layout, exception types and error numbers.
//
//   std::filesystem::space reports the virtual quota. hard_link_count
//   on a linked directory returns two plus its immediate subdirectory
//   count. current_path follows renames. Relative exists uses the new path.
//   Use error_code overloads or catch filesystem_error. With file streams,
//   use unget immediately after reading. An intervening tellg can break it.
//
//   Execution policies use a serial backend even with threads enabled.
//   In single-threaded builds, thread, jthread and forced launch::async
//   throw system_error. Default async can defer work to the caller.
//   recursive_mutex permits nested lock and try_lock in both modes.
//   Match each successful acquisition with one unlock.
//   Prefer jthread with a stop token. Cancelling via a pthread native
//   handle can skip automatic destructors. Catch exceptions inside each
//   worker. A promise can pass an exception to its future. A Wasm trap,
//   fatal sanitizer report or Force kill bypasses ordinary unwinding.
//
//   No std::system, std::clock or chrono time-zone database. current_zone,
//   locate_zone, get_tzdb, get_tzdb_list, reload_tzdb, remote_version and
//   zoned_time are unavailable. locale construction does not install data.
//   The per-header notes cover edition restrictions and missing overloads.
//
// Platform
//   Clang compiles one source file with -O0, debug information and _GNU_SOURCE.
//   Supported POSIX functions such as getline need no extra feature macro.
//   Pointers, size_t, int and long are 32 bits. long long is 64 bits.
//   Both builds enable SIMD128, AddressSanitizer and UndefinedBehaviorSanitizer.
//   C++ exceptions work in both builds. A catch block cannot handle a Wasm
//   trap or a fatal sanitizer report.
//   This reference targets C++23, the default. The toolbar also offers C++11,
//   C++14, C++17, C++20 and a C++26 preview. Legacy declarations can warn.
//   Select C++17 for result_of_t and shared_ptr::unique().
//
// Arguments, streams and files
//   Use int main(int argc, char **argv). argv[0] is "program.wasm".
//   The Arguments field supplies UTF-8 strings. Empty arguments are valid.
//   The editor sends UTF-8 to stdin and adds one newline per submission.
//   Flush a prompt before reading. Without interactive input, reads return EOF.
//   The working directory starts at / with /tmp available. The environment
//   starts empty. Each language has its own files. Use #include "path.h"
//   for a local header. Only main is compiled as a translation unit.
//   Virtual file contents have a separate 512 MiB quota. The editor saves
//   up to 5 MiB of base64 file data locally, subject to browser storage quotas.
//   Programs have no access to host files, network sockets, subprocesses or host signals.
//
// Program memory
//   At startup the runner tries a 512 MiB RAM limit, then 256 MiB and 128 MiB if
//   reservation fails. Once user code starts, the runner never retries it.
//   Main has a 32 MiB stack at every limit. Each child defaults to 2 MiB.
//   Threaded runs reserve a separate 2 MiB signal stack before main.
//   The signal worker uses none of the configured child slots.
//   Stacks and the shared heap use the same linear memory. Each configured
//   child slot reserves another 128 KiB even when idle. AddressSanitizer
//   reserves 1/8 of the limit plus 6 MiB. Freed user blocks stay quarantined
//   until exit. With eight default children, the heap, globals and other data
//   have at most 391, 167 or 55 MiB at the three limits respectively.
//
// Browser runner
//   Threads and interactive stdin require cross-origin isolation and shared
//   Wasm memory. Configure 0 to 64 child workers. Zero disables threading.
//   CPU queries report the configured child limit (8 by default), excluding
//   main. Busy workers still count. Single-threaded builds report 1.
//   A spawn can fail earlier if memory is low. Join workers before main exits.
//   The runner checks some lock errors and deadlocks. It cannot detect data races.
//   One job runs at a time. Interrupt sends SIGINT. Force kill sends SIGKILL
//   directly from the page, even if a handler is stuck. It ends the program
//   and its threads, drops unsaved file changes and keeps cached builds.
//   Compile shows the original build time on a cache hit. Run includes time
//   waiting for input. Both times appear on the Build and Output tabs.
//   There is no compile or run deadline and no fixed stdin or output size cap.
//   Queued input and displayed output consume browser memory.
//   Up to 8 builds share a 24 MiB cache. Changing the language standard
//   or project files requires a matching build. Arguments and stdin can change.
//   The compiler worker expires after 5 idle minutes by default.

#ifndef PLAYGROUND_HEADERS_HPP
#define PLAYGROUND_HEADERS_HPP

// Containers and views
// Names in the C++ sections belong to std unless a nested namespace is shown.

#include <version>
// Library feature-test macros, including __cpp_lib_ranges and __cpp_lib_expected
// Legacy headers <ccomplex>, <ciso646>, <cstdalign>, <cstdbool> and <ctgmath>
// can produce deprecation warnings. Use <complex>, <cmath> and <version>.

#include <array>
// array<T, N>  data, at, begin, end
// operator[], front, back, size, max_size, empty, fill, swap, get, to_array
// Iteration for array, vector, deque, list, map, set, flat_map and flat_set
// includes begin, end, cbegin, cend, rbegin, rend, crbegin, crend.

#include <vector>
// vector<T>  reserve, capacity, resize, size, empty, clear, data, at, front, back
//            push_back, emplace_back, pop_back, insert, erase, begin, end
// operator[], max_size, shrink_to_fit, get_allocator, swap
// assign, assign_range, insert_range, append_range, emplace, erase_if

#include <deque>
// deque<T>  push_front, push_back, pop_front, pop_back, front, back, empty
// assign, assign_range, insert, insert_range, emplace, emplace_front, emplace_back
// append_range, prepend_range, erase, erase_if, clear, swap, resize, shrink_to_fit
// size, max_size, get_allocator, at, operator[]

#include <list>
// list<T>  push_front, push_back, front, back, sort, unique, size
// assign, assign_range, insert, insert_range, emplace, emplace_front, emplace_back
// append_range, prepend_range, erase, erase_if, clear, swap, resize, empty, max_size
// get_allocator, pop_front, pop_back, splice, reverse, merge, remove, remove_if

#include <forward_list>
// forward_list<T>  push_front, front, begin, insert_after, reverse
// assign, assign_range, prepend_range, before_begin, cbefore_begin, end, cbegin, cend
// emplace_after, emplace_front, insert_range_after, erase_after, pop_front, empty
// get_allocator, max_size, clear, resize, swap, splice_after, sort, unique, merge, remove, remove_if

#include <queue>
// queue<T>  push, emplace, pop, front, back, size
// priority_queue<T>  push, pop, top
// Both queues support emplace, push_range, size, empty, swap.

#include <stack>
// stack<T>  push, emplace, pop, top, size, empty

#include <map>
// map<K, V>  insert, emplace, operator[], at, find, end, contains, erase, size, clear, empty
// at throws out_of_range for a missing key.
// multimap also supports the shared associative container operations below.
// map, unordered_map and flat_map support try_emplace, insert_or_assign, operator[] and at.
// All the maps and sets below (including the multi variants) support
// insert, insert_range, emplace, emplace_hint, begin, end, cbegin, cend, find,
// count, contains, equal_range, erase, clear, empty, size, max_size and swap.
// Ordered containers also provide lower_bound, upper_bound, key_comp and value_comp.
// The node-based containers support get_allocator, extract(key) and merge.

#include <unordered_map>
// unordered_map<K, V>  insert, emplace, operator[], at, find, end, contains, erase, size, clear, empty
// unordered_multimap. Unordered maps and sets support bucket, bucket_count,
// max_bucket_count, bucket_size, load_factor, max_load_factor, key_eq, hash_function, reserve, rehash.

#include <set>
// set<K>  insert, emplace, begin, end, find, contains, erase, size, clear, empty
// multiset

#include <unordered_set>
// unordered_set<K>  insert, emplace, end, find, contains, erase, size, clear, empty
// unordered_multiset

#include <flat_map>
// flat_map<K, V>  insert, at
// keys, values, extract and replace. Insertion can invalidate references to existing elements.

#include <flat_set>
// flat_set<K>  insert, contains
// extract and replace

#include <span>
// span<T>  begin, end, size, front, back, first, last, subspan, operator[]
// rbegin, rend, empty, data, size_bytes, as_bytes, as_writable_bytes

#include <mdspan>
// mdspan over a 2D array, with multidimensional operator[]
// rank, rank_dynamic, extent, static_extent, empty, size, data_handle, stride
// is_unique, is_strided, is_exhaustive, mapping, extents, accessor
// extents::extent, mapping::required_span_size, default_accessor::access

#include <initializer_list>
// initializer_list<T>  begin, size

// Algorithms and numeric operations

#include <algorithm>
// Legacy algorithm random_shuffle
// sort, stable_sort, is_sorted, reverse, copy, fill, transform, equal
// find, count, all_of, any_of, none_of, binary_search, lower_bound, upper_bound
// min, max, min_element, max_element, clamp, ranges::sort
// for_each, for_each_n, count_if, find_if, find_if_not, find_end, find_first_of
// adjacent_find, search, search_n, mismatch, is_permutation, copy_if, copy_n
// copy_backward, move, move_backward, iter_swap, swap_ranges, fill_n, generate, generate_n
// replace, replace_if, replace_copy, replace_copy_if, remove, remove_if, remove_copy
// remove_copy_if, unique, unique_copy, reverse_copy, rotate, rotate_copy, shift_left, shift_right
// sample, shuffle, partition, partition_copy, stable_partition, is_partitioned, partition_point
// is_sorted_until, equal_range, partial_sort, partial_sort_copy, nth_element, merge, inplace_merge
// includes, set_union, set_intersection, set_difference, set_symmetric_difference
// make_heap, push_heap, pop_heap, sort_heap, is_heap, is_heap_until, minmax, minmax_element
// lexicographical_compare, lexicographical_compare_three_way, next_permutation, prev_permutation
// ranges::contains, ranges::contains_subrange, ranges::starts_with, ranges::ends_with

#include <execution>
// std::execution::seq, unseq, par, par_unseq
// sequenced_policy, unsequenced_policy, parallel_policy, parallel_unsequenced_policy
// std::is_execution_policy, std::is_execution_policy_v
// The bundled libc++ uses a serial backend even in threaded builds.
// Tested with sort, transform, for_each and reduce. Use thread or jthread
// for actual workers. An exception escaping a policy callback can terminate the program.

#include <iterator>
// back_inserter, distance, next, prev
// advance, inserter, make_reverse_iterator, make_move_iterator, size, ssize, empty, data
// front_inserter, counted_iterator, reverse_iterator, move_iterator
// istream_iterator, ostream_iterator, istreambuf_iterator, ostreambuf_iterator
// contiguous_iterator, random_access_iterator, bidirectional_iterator, forward_iterator
// input_iterator, output_iterator, indirectly_readable, indirectly_writable
// sentinel_for, sized_sentinel_for, sortable, permutable, indirectly_swappable
// begin, end, cbegin, cend, rbegin, rend, crbegin, crend

#include <ranges>
// views::filter, views::transform, views::take
// views::all, views::single, views::iota, views::repeat, views::drop, views::reverse, views::zip
// ranges::to, ranges::size, ranges::distance
// views::empty, views::counted, views::take_while, views::drop_while, views::common
// views::as_rvalue, views::split, views::lazy_split, views::join, views::join_with
// views::chunk_by, views::adjacent, views::pairwise, views::adjacent_transform
// views::pairwise_transform, views::zip_transform, views::keys, views::values
// views::elements, views::istream
// In namespace ranges
//   begin, end, cbegin, cend, rbegin, rend, crbegin, crend, data, cdata, ssize, empty
//   advance, next, prev, iter_move, iter_swap, swap, subrange
//   range, view, borrowed_range, input_range, output_range, forward_range
//   bidirectional_range, random_access_range, contiguous_range, common_range
//   sized_range, viewable_range

#include <numeric>
// accumulate, inner_product, iota, gcd, lcm, midpoint
// reduce, transform_reduce, partial_sum, adjacent_difference, inclusive_scan, exclusive_scan
// transform_inclusive_scan, transform_exclusive_scan

#include <functional>
// Legacy adapters include unary_function, binary_function, bind1st, bind2nd, ptr_fun,
// mem_fun, mem_fun_ref, not1, not2 and the old function object typedefs
// function, invoke, ref, reference_wrapper::get, identity
// Calling an empty function throws bad_function_call.
// invoke_r, cref, plus, equal_to, bind, bind_front, bind_back, not_fn
// minus, multiplies, divides, modulus, negate, bit_and, bit_or, bit_xor, bit_not
// logical_and, logical_or, logical_not, not_equal_to, less, greater, less_equal, greater_equal
// function::swap, target_type, target, default_searcher, boyer_moore_searcher, boyer_moore_horspool_searcher
// mem_fn worked with a data member. Using &vector<int>::size triggered a compiler assertion.

#include <bit>
// bit_cast, byteswap, popcount, has_single_bit, bit_width, bit_floor, bit_ceil, rotl, rotr
// countl_one, countl_zero, countr_one, countr_zero, endian::native

#include <bitset>
// bitset<N>  set, flip, reset, test, count, none, to_ulong
// operator[], size, any, all, to_ullong, to_string
// to_ulong throws overflow_error if the value needs more than 32 bits.

#include <complex>
// complex<double>, abs
// real, imag, norm, arg, conj, proj, polar, sqrt, pow, exp, log, log10
// sin, cos, tan, asin, acos, atan, sinh, cosh, tanh, asinh, acosh, atanh

#include <numbers>
// numbers::pi
// numbers::e, log2e, log10e, inv_pi, inv_sqrtpi, ln2, ln10, sqrt2, sqrt3, inv_sqrt3, egamma, phi

#include <limits>
// numeric_limits<int>::max
// numeric_limits<float>  min, max, lowest, epsilon, denorm_min, round_error
// infinity, quiet_NaN, signaling_NaN

#include <ratio>
// ratio<N, D>::num
// den, ratio_add, ratio_subtract, ratio_multiply, ratio_divide, ratio_equal,
// ratio_not_equal, ratio_less, ratio_less_equal, ratio_greater, ratio_greater_equal

#include <valarray>
// valarray<T>  sum, min, max, size
// operator[], shift, cshift, apply, swap, resize

#include <random>
// random_device, mt19937, uniform_int_distribution<int> with operator()
// random_device::entropy, seed_seq::size, param, generate, generate_canonical
// Engines with seed, discard, operator(), min and max
//   default_random_engine, minstd_rand0, minstd_rand, mt19937, mt19937_64
//   ranlux24_base, ranlux48_base, ranlux24, ranlux48, knuth_b, independent_bits_engine
// Distributions with param, reset, operator(), min and max
//   uniform_int_distribution, uniform_real_distribution, bernoulli_distribution
//   binomial_distribution, geometric_distribution, negative_binomial_distribution
//   poisson_distribution, exponential_distribution, gamma_distribution, weibull_distribution
//   extreme_value_distribution, normal_distribution, lognormal_distribution, chi_squared_distribution
//   cauchy_distribution, fisher_f_distribution, student_t_distribution, discrete_distribution
//   piecewise_constant_distribution, piecewise_linear_distribution

// Strings, formatting and pattern matching

#include <string>
// string  append, push_back, insert, erase, replace, at, length, size, c_str, data
//         find, substr, contains
// assign, assign_range, append_range, insert_range, replace_with_range, operator+=
// pop_back, clear, resize, resize_and_overwrite, reserve, capacity, shrink_to_fit, max_size
// empty, get_allocator, operator[], front, back, copy, swap, starts_with, ends_with
// begin, end, cbegin, cend, rbegin, rend, crbegin, crend
// compare, rfind, find_first_of, find_last_of, find_first_not_of, find_last_not_of
// Free functions include erase, erase_if, getline, to_string, to_wstring.
// Long double works with stold, to_string, to_wstring and string streams.
// stoi, stol, stoll, stoul, stoull, stof, stod and stold throw invalid_argument
// if no number can be read and out_of_range if the result is out of range.
// string::at and wstring::at throw out_of_range for an invalid index, as
// does string::substr for a position past size(). reserve can throw length_error.
// Use from_chars for a checked conversion without exceptions.

#include <string_view>
// string_view  starts_with, ends_with, contains, find, substr, remove_prefix
//              remove_suffix, front, back, size
// at and substr use the same out_of_range checks as string.
// length, max_size, empty, operator[], at, data, copy, swap, compare, rfind
// begin, end, cbegin, cend, rbegin, rend, crbegin, crend
// find_first_of, find_last_of, find_first_not_of, find_last_not_of

#include <charconv>
// to_chars, from_chars for integer and floating-point values

#include <format>
// format, format_to
// formatted_size, format_to_n, make_format_args, vformat, vformat_to
// vformat throws format_error for an invalid runtime format string.

#include <print>
// print, println

#include <locale>
// locale::classic, locale::name, isalpha with a locale
// use_facet throws bad_cast if the requested facet is missing.
// has_facet, use_facet, ctype<char>::toupper, tolower, isdigit, isspace, isupper
// islower, isxdigit, isalnum, isprint, isgraph, iscntrl, isblank, ispunct

#include <codecvt>
// Legacy conversions with codecvt_utf8, codecvt_utf16, codecvt_utf8_utf16
// and wstring_convert::from_bytes, to_bytes, converted. Deprecated in C++17.
// With the default error handling, invalid UTF-8 in from_bytes throws range_error.

#include <regex>
// regex, regex_match, regex_search, regex_replace
// An invalid pattern throws regex_error.

// Streams and virtual files

#include <iosfwd>
// Forward declarations of the standard stream types.

#include <syncstream>
// basic_syncbuf, syncbuf, wsyncbuf  emit, get_wrapped, get_allocator, set_emit_on_sync, swap
// basic_osyncstream, osyncstream, wosyncstream  emit, get_wrapped, rdbuf
// Buffer output until emit() or destruction. Use synchronized streams for
// every writer to the same destination buffer to keep records together.
// No std::emit_on_flush, std::noemit_on_flush or std::flush_emit manipulators.

#include <iostream>
// cin, cout, cerr, operator>>, operator<<, endl

#include <iomanip>
// setw, setfill, hex
// setbase, setprecision, quoted, dec, oct, fixed, scientific, hexfloat, defaultfloat
// boolalpha, noboolalpha, ws, flush
// put_time, get_time, setiosflags, resetiosflags, left, right, internal
// showbase, noshowbase, showpoint, noshowpoint, showpos, noshowpos
// uppercase, nouppercase, unitbuf, nounitbuf, skipws, noskipws, ends

#include <ios>
// good, fail, bad, clear, eof on stream objects
// rdstate, setstate, exceptions (get or set the mask), flags, setf, unsetf, copyfmt
// width, precision, fill, tie, rdbuf, imbue, getloc, widen, narrow, xalloc, iword, pword
// By default, check the stream state after a failed read or open.
// With exceptions(ios_base::failbit), invalid integer input or opening a
// missing file for reading throws ios_base::failure with code io_errc::stream.

#include <istream>
// get, read, gcount, peek, ignore, unget, putback, seekg, tellg, operator>>
// getline, readsome, sync
// On a file stream, unget immediately after reading. Calling tellg in
// between can discard the putback area.

#include <ostream>
// put, write, flush, seekp, tellp, operator<<

#include <sstream>
// stringstream, istringstream, ostringstream, str, stringbuf
// view on string streams and stringbuf

#include <strstream>
// Legacy istrstream, ostrstream and strstream. Output supports pcount,
// str and freeze. Prefer <sstream> for new code.

#include <streambuf>
// sputc, sgetc, sbumpc on a string buffer
// in_avail, snextc, sungetc, sgetn, sputbackc, sputn, pubsync, pubseekpos
// pubseekoff, pubimbue, getloc

#include <fstream>
// ifstream, ofstream, fstream  open, is_open, close with relative paths
// Binary, append and combined read/write modes work.
// fstream::rdbuf, swap, filebuf::open, is_open, sputc, close

#include <filesystem>
// Names below belong to std::filesystem.
// path
//   assign, append, concat, operator/, operator/=, operator+=, clear, swap
//   make_preferred, remove_filename, replace_filename, replace_extension
//   native, c_str, string, wstring, u8string, u16string, u32string
//   generic_string, generic_wstring, generic_u8string, generic_u16string, generic_u32string
//   compare, begin, end, empty, is_absolute, is_relative
//   root_name, root_directory, root_path, relative_path, parent_path, filename,
//   stem, extension and the corresponding has_... queries
//   lexically_normal, lexically_relative, lexically_proximate
// Free functions
//   hash_value, swap, u8path (deprecated), current_path (get and set), absolute
//   canonical, weakly_canonical, relative, proximate
//   create_directory, create_directories, rename, remove, remove_all, resize_file
//   copy (recursive, copy_symlinks, create_hard_links), copy_file, create_hard_link
//   hard_link_count, create_symlink, create_directory_symlink, read_symlink, copy_symlink
//   exists, equivalent, file_size, is_empty, status, status_known, symlink_status
//   is_regular_file, is_directory, is_symlink, is_other, is_block_file,
//   is_character_file, is_fifo, is_socket. The virtual tree contains files,
//   directories and symbolic links. Links cannot leave the virtual root.
//   last_write_time (get and set), permissions, space, temp_directory_path (/tmp)
// file_status  type, permissions (changing the object only)
// directory_entry
//   assign, replace_filename, refresh, path, exists, file_size, last_write_time, hard_link_count
//   status, symlink_status and the file type queries above
// directory_iterator and recursive_directory_iterator
//   begin, end, operator*, operator->, operator++, increment
//   The recursive iterator adds depth, options, pop, recursion_pending, disable_recursion_pending
// Errors and limits
//   Catch std::filesystem::filesystem_error for failed operations. Use code(),
//   path1(), path2() and what() to inspect the error. This works in workers too.
//   If the destination already exists, copy_file(src, dst) throws. Passing
//   std::error_code ec as a third argument returns false and sets ec.
//   copy_options::skip_existing skips the copy without an error.
//   copy_options::overwrite_existing replaces contents and mode.
//   copy_options::update_existing copies only when the source is newer.
//   A new copy uses the creation mask. Check permissions() after copying.
//   Owner permissions apply to later opens.
//   space reports the 512 MiB virtual file quota. Hard links share storage.
//   Browser memory may run out sooner. Path lookup follows at most 40 symbolic links.

// Values, memory and exceptions

#include <optional>
// optional<T>  has_value, value, value_or, emplace, reset, operator*
// make_optional, swap, transform, and_then, or_else
// value() throws bad_optional_access when the optional is empty.

#include <expected>
// expected<T, E>  value
// unexpected, has_value, error, value_or, operator*, swap, emplace
// and_then, or_else, transform, transform_error, bad_expected_access::error

#include <variant>
// variant, get, get_if, holds_alternative, visit
// index, emplace, valueless_by_exception, swap, bad_variant_access

#include <any>
// any, any_cast, type, has_value, reset
// make_any, emplace, swap, bad_any_cast

#include <tuple>
// tuple, make_tuple, get, tie, apply
// tuple_cat, make_from_tuple, forward_as_tuple

#include <utility>
// make_pair, swap, exchange
// as_const, in_range, cmp_equal, cmp_not_equal, cmp_less, cmp_greater
// forward, forward_like, move_if_noexcept, declval, to_underlying
// make_integer_sequence, make_index_sequence, index_sequence_for, integer_sequence::size
// cmp_less_equal, cmp_greater_equal

#include <compare>
// is_lt with a three-way comparison result
// is_eq, is_neq, is_gt, is_gteq, is_lteq
// strong_order, weak_order, partial_order, compare_three_way
// three_way_comparable, three_way_comparable_with

#include <concepts>
// integral<T>
// same_as, derived_from, convertible_to, common_reference_with, common_with
// signed_integral, unsigned_integral, floating_point, assignable_from, swappable, swappable_with
// destructible, constructible_from, default_initializable, move_constructible, copy_constructible
// equality_comparable, equality_comparable_with, totally_ordered, totally_ordered_with
// movable, copyable, semiregular, regular, invocable, regular_invocable, predicate
// relation, equivalence_relation, strict_weak_order

#include <type_traits>
// result_of and is_literal_type are available through C++17.
// Use C++14 or C++17 for result_of_t and C++17 for is_literal_type_v.
// In C++20 and later, use invoke_result_t for the result of a call.
// is_integral_v<T>
// Use the _v suffix for a trait value and _t for the type from a transformation.
// is_void, is_null_pointer, is_integral, is_floating_point, is_array, is_bounded_array
// is_unbounded_array, is_enum, is_scoped_enum, is_union, is_class, is_function
// is_pointer, is_lvalue_reference, is_rvalue_reference, is_member_object_pointer
// is_member_function_pointer, is_member_pointer, is_fundamental, is_arithmetic
// is_scalar, is_object, is_compound, is_reference, is_const, is_volatile, is_trivial
// is_trivially_copyable, is_standard_layout, is_empty, is_polymorphic, is_abstract
// is_final, is_aggregate, is_signed, is_unsigned, is_implicit_lifetime
// has_unique_object_representations, has_virtual_destructor
// is_constructible, is_default_constructible, is_copy_constructible, is_move_constructible
// is_assignable, is_copy_assignable, is_move_assignable, is_destructible
// These eight also work with is_trivially_ and is_nothrow_ prefixes.
// is_same, is_base_of, is_convertible, is_swappable, is_swappable_with, is_invocable, is_invocable_r
// is_nothrow_convertible, is_nothrow_swappable, is_nothrow_swappable_with
// is_nothrow_invocable, is_nothrow_invocable_r, is_constant_evaluated(), rank, extent, alignment_of
// add_const, add_volatile, add_cv, add_pointer, add_lvalue_reference, add_rvalue_reference
// remove_const, remove_volatile, remove_cv, remove_cvref, remove_pointer, remove_reference
// remove_extent, remove_all_extents, make_unsigned, make_signed, decay, underlying_type
// type_identity, void_t, enable_if, conditional, invoke_result, common_type, common_reference
// true_type, false_type, conjunction, disjunction, negation

#include <typeinfo>
// typeid, type_info comparisons
// type_info::name, hash_code, before
// Failed dynamic_cast to a reference throws bad_cast. For a polymorphic
// type, typeid(*p) throws bad_typeid if p is null.

#include <typeindex>
// type_index constructed from typeid
// type_index::name, hash_code

#include <source_location>
// source_location::current, line
// file_name, function_name, column

#include <coroutine>
// noop_coroutine, resume
// address, done, destroy on the no-op handle
// suspend_never::await_ready, suspend_always::await_ready

#include <memory>
// Legacy support includes auto_ptr, raw_storage_iterator, get_temporary_buffer
// and return_temporary_buffer. shared_ptr::unique is available through C++17.
// make_unique, make_shared, construct_at, destroy_at
// unique_ptr and shared_ptr  operator*, reset
// shared_ptr::get, weak_ptr::lock, weak_ptr::expired
// Constructing shared_ptr from an expired weak_ptr throws bad_weak_ptr.
// make_unique_for_overwrite, make_shared_for_overwrite, static_pointer_cast
// unique_ptr::get, get_deleter, release, shared_ptr::use_count
// weak_ptr::owner_before, use_count, reset, addressof, to_address
// allocator::allocate, deallocate, uninitialized_fill_n, destroy_n

#include <memory_resource>
// pmr::monotonic_buffer_resource with pmr::vector
// pmr::get_default_resource, pmr::new_delete_resource, memory_resource::is_equal
// monotonic_buffer_resource  allocate, deallocate, upstream_resource, release
// Allocating from pmr::null_memory_resource() throws bad_alloc.

#include <scoped_allocator>
// scoped_allocator_adaptor  allocate, deallocate

#include <new>
// Global operator new and operator delete
// An oversized allocation throws bad_alloc. The nothrow form returns nullptr.
// launder

#include <exception>
// Legacy uncaught_exception is available. get_unexpected and set_unexpected
// are available through C++20. C++23 uses unexpected<E> from <expected>.
// current_exception, exception::what
// uncaught_exceptions
// make_exception_ptr, rethrow_exception
// Both builds support typed catches, rethrow and destructor cleanup.
// Catch exceptions inside each worker. Use a promise to pass one to its caller.

#include <stdexcept>
// runtime_error and catching out_of_range from vector::at
// logic_error, invalid_argument, domain_error, length_error, range_error, overflow_error, underflow_error

#include <system_error>
// make_error_code, error_code::value, error_code::message, system_error::code
// generic_category, system_category, error_category::name, make_error_condition
// error_code::category, default_error_condition, assign, clear

// Clocks and concurrency

#include <chrono>
// chrono::steady_clock::now, chrono::system_clock::now, chrono::system_clock::to_time_t
// chrono::duration_cast, duration::count, year_month_day::ok
// chrono::system_clock::from_time_t, time_point_cast, time_since_epoch, abs, floor, round, ceil
// year_month_day::year, month, day, year::is_leap, weekday, sys_days
// hh_mm_ss::hours, minutes, seconds, is_negative

#include <atomic>
// atomic<int>  load, store, exchange, fetch_add, fetch_sub, compare_exchange_strong, notify_all
// is_lock_free, compare_exchange_weak, fetch_and, fetch_or, fetch_xor, wait, notify_one
// atomic_flag  test_and_set, test, clear, wait, notify_one, notify_all
// atomic_ref<int>  fetch_add, load on aligned data
// atomic_thread_fence, atomic_signal_fence
// Wait tests used a value that was already different.

#include <thread>
// this_thread::get_id, this_thread::yield, this_thread::sleep_for, this_thread::sleep_until
// thread::hardware_concurrency returns the configured child worker limit
// (8 by default, excluding main) or 1 in single-threaded builds.
// thread::joinable, get_id, swap
// join or detach on a default-constructed thread throws system_error
// with errc::invalid_argument. Destroying a joinable thread calls terminate().
// Construction throws system_error with errc::not_supported when threading
// is disabled or errc::resource_unavailable_try_again at the worker limit.
// Threaded builds only
//   thread construction and join, jthread construction and request_stop
//   Join before program exit to let the worker finish releasing its stack.
//   jthread::get_stop_source, get_stop_token, get_id, joinable, join
//   A jthread needs C++20 or later. Have the worker check stop_requested()
//   on its stop token. A stop request alone cannot interrupt a running loop.
// A returning worker runs its thread_local destructors before join returns.
// On normal exit, main runs its thread_local destructors before atexit handlers.

#include <stop_token>
// stop_source::get_token, stop_source::request_stop, stop_callback
// stop_source::stop_possible, stop_source::stop_requested
// stop_token::stop_possible, stop_token::stop_requested

#include <mutex>
// mutex::lock, try_lock, unlock, lock_guard, unique_lock, scoped_lock, call_once
// lock, try_lock on multiple mutexes
// unique_lock  owns_lock, mutex, lock, try_lock, unlock, release
// lock() without an associated mutex throws system_error (operation_not_permitted).
// If the initializer throws, the next call_once with that flag can retry it.
// timed_mutex::try_lock_for, recursive_timed_mutex::try_lock_until when uncontended
// recursive_mutex::lock, try_lock, unlock
// The owner can lock repeatedly in both modes. Unlock once per acquisition.

#include <shared_mutex>
// shared_mutex::lock_shared, unlock_shared, shared_lock
// shared_mutex  lock, try_lock, unlock, try_lock_shared
// shared_lock  lock, try_lock, unlock, owns_lock, mutex
// shared_timed_mutex::try_lock_shared_for when uncontended

#include <condition_variable>
// condition_variable::notify_one, notify_all, wait with an already satisfied predicate
// wait_for, wait_until with an already satisfied predicate
// condition_variable_any  notify_one, notify_all, wait with an already satisfied predicate

#include <future>
// promise::get_future, set_value, future::wait, get, async with launch::deferred
// future  valid, share, wait_for, wait_until
// shared_future  valid, wait, wait_for, wait_until, get
// packaged_task  get_future, valid, operator(), reset
// promise<int> and promise<void> support set_exception(current_exception()).
// future::get rethrows the stored exception, even after the worker exits.
// Repeating get_future throws future_error (future_already_retrieved).
// Setting a result twice throws future_error (promise_already_satisfied).
// If the promise is destroyed without a result, get throws future_error
// (broken_promise).
// Exceptions from packaged_task and async reach the caller through get().
// shared_future::get rethrows the stored exception on each call.
// launch::async requires a threaded build. Otherwise it throws system_error.

#include <barrier>
// barrier::arrive_and_wait with one participant
// arrive, wait, arrive_and_drop with one participant

#include <latch>
// latch::count_down, try_wait, wait
// arrive_and_wait, max

#include <semaphore>
// binary_semaphore::release, try_acquire
// counting_semaphore  acquire, release, try_acquire_for, try_acquire_until, max

// C library wrappers in the std namespace

#include <cerrno>
// errno and EINVAL

#include <cstdarg>
// va_list and the va_start, va_arg, va_copy, va_end macros

#include <cassert>
// assert macro

#include <csetjmp>
// std::jmp_buf, std::longjmp and the setjmp macro. Stay in the same thread
// and never jump across a nontrivial destructor or into a returned function.

#include <cstddef>
// size_t

#include <cstdint>
// uint32_t

#include <cinttypes>
// imaxabs, imaxdiv, strtoimax, strtoumax, wcstoimax, wcstoumax

#include <climits>
// INT_MAX

#include <cfloat>
// FLT_MAX

#include <cstdio>
// fclose, fflush, setbuf, setvbuf, fprintf, fscanf, snprintf, sprintf, sscanf, vfprintf
// vfscanf, vsscanf, vsnprintf, vsprintf, fgetc, fgets, fputc, fputs, getc, putc, ungetc
// fread, fwrite, fgetpos, fseek, fsetpos, ftell, rewind, clearerr, feof, ferror, perror
// fopen, freopen, remove, rename, getchar, scanf, vscanf, printf, putchar, puts, vprintf
// tmpfile, tmpnam

#include <cstdlib>
// atof, atoi, atol, atoll, strtod, strtof, strtold, strtol, strtoll, strtoul, strtoull, rand
// srand, calloc, free, malloc, realloc, atexit, exit, _Exit, getenv, bsearch, qsort, abs
// labs, llabs, div, ldiv, lldiv, mblen, mbtowc, wctomb, mbstowcs, wcstombs, at_quick_exit
// quick_exit, aligned_alloc

#include <cstring>
// memcpy, memmove, strcpy, strncpy, strcat, strncat, memcmp, strcmp, strncmp, strcoll
// strxfrm, memchr, strchr, strcspn, strpbrk, strrchr, strspn, strstr, strtok, memset
// strerror, strlen

#include <cctype>
// isalnum, isalpha, isblank, iscntrl, isdigit, isgraph, islower, isprint, ispunct
// isspace, isupper, isxdigit, tolower, toupper

#include <clocale>
// setlocale, localeconv

#include <cwchar>
// fwprintf, fwscanf, swprintf, vfwprintf, vswprintf, swscanf, vfwscanf, vswscanf, fgetwc
// fgetws, fputwc, fputws, fwide, getwc, putwc, ungetwc, wcstod, wcstof, wcstold, wcstol, wcstoll
// wcstoul, wcstoull, wcscpy, wcsncpy, wcscat, wcsncat, wcscmp, wcscoll, wcsncmp, wcsxfrm
// wcschr, wcspbrk, wcsrchr, wcsstr, wmemchr, wcscspn, wcslen, wcsspn, wcstok, wmemcmp
// wmemcpy, wmemmove, wmemset, wcsftime, btowc, wctob, mbsinit, mbrlen, mbrtowc, wcrtomb
// mbsrtowcs, wcsrtombs, getwchar, vwscanf, wscanf, putwchar, vwprintf, wprintf

#include <cwctype>
// iswalnum, iswalpha, iswblank, iswcntrl, iswdigit, iswgraph, iswlower, iswprint
// iswpunct, iswspace, iswupper, iswxdigit, iswctype, wctype, towlower, towupper
// towctrans, wctrans

#include <cuchar>
// mbrtoc16, c16rtomb, mbrtoc32, c32rtomb
// For UTF-8 use <uchar.h> and ::mbrtoc8 or ::c8rtomb.
// This libc++ lacks std::mbrtoc8 and std::c8rtomb.

#include <ctime>
// difftime, mktime, time, asctime, ctime, gmtime, localtime, strftime, timespec_get

#include <cfenv>
// feclearexcept, fegetexceptflag, feraiseexcept, fesetexceptflag, fetestexcept
// fegetround, fesetround, fegetenv, feholdexcept, fesetenv, feupdateenv

#include <cmath>
// signbit, fpclassify, isfinite, isinf, isnan, isnormal, isgreater, isgreaterequal
// isless, islessequal, islessgreater, isunordered, abs, acos, asin, atan, atan2, ceil
// cos, cosh, exp, fabs, floor, fmod, frexp, frexpf, ldexp, log, log10, modf, modff, pow
// sin, sinh, sqrt, tan, tanh, acosh, asinh, atanh, cbrt, copysign, erf, erfc, exp2, expm1
// fdim, fma, fmax, fmin, hypot, ilogb, ilogbf, lgamma, llrint, llrintf, llround, llroundf
// log1p, log2, logb, lrint, lrintf, lround, lroundf, nan, nanf, nearbyint, nextafter
// nexttoward, nexttowardf, remainder, remquo, remquof, rint, round, scalbln, scalbn
// tgamma, trunc, frexpl, modfl, ilogbl, llrintl, llroundl, lrintl, lroundl, nanl
// nexttowardl, remquol

// C and POSIX interfaces in the global namespace

// Input, output and memory

#include <stdio.h>
// Console and streams
//   printf, fprintf, vprintf, vfprintf, puts, fputs, putchar, putc, fputc
//   scanf, fscanf, vscanf, vfscanf, getchar, getc, fgetc, ungetc, fgets, getline, getdelim
//   sprintf, snprintf, asprintf, vsprintf, vsnprintf, sscanf, vsscanf
// Use %Lf for long double, including with snprintf and sscanf.
// Binary output accepts %b and %B. For binary input use %b.
// Virtual files and memory streams
//   fopen, fdopen, fmemopen, open_memstream, fileno, fread, fwrite, fflush, fclose
//   fseek, fseeko, ftell, ftello, fgetpos, fsetpos, rewind, feof, ferror, clearerr
//   setbuf, setvbuf, rename, renameat, remove, dprintf, getc_unlocked
// freopen, setbuffer, setlinebuf, getw, putw, fgetln, fopencookie, vasprintf, vdprintf
// getchar_unlocked, putchar_unlocked, putc_unlocked, fgetc_unlocked, fputc_unlocked
// fgets_unlocked, fputs_unlocked, fread_unlocked, fwrite_unlocked, fflush_unlocked
// feof_unlocked, ferror_unlocked, clearerr_unlocked, fileno_unlocked
// perror
// tmpfile, tmpnam
// Temporary files use the virtual directory. tmpfile removes its name on open.
// No popen or pclose.
// Threaded builds only
//   flockfile, ftrylockfile, funlockfile

#include <stdarg.h>
// va_start, va_arg, va_copy, va_end

#include <stdlib.h>
// malloc, calloc, realloc, reallocarray, aligned_alloc, posix_memalign, free
// free_sized, free_aligned_sized, strfromd, strfromf, strfroml
// Use the original allocation size and alignment. The runtime trusts these arguments.
// Floating conversions accept a single conversion with optional precision.
// Integer parsing with base 0 or 2 accepts 0b and 0B prefixes.
// atoi, atol, atoll, atof, strtol, strtoul, strtoll, strtoull, strtof, strtod, strtold
// abs, labs, llabs, div, ldiv, lldiv, qsort, bsearch
// qsort_r, strtonum
// Pass context last to qsort_r and to its three-argument comparator.
// Use strtonum(text, min, max, &error) for decimal input.
// Check error even when the result is zero. It is null on success.
// rand, srand, random, srandom, arc4random, arc4random_buf, arc4random_uniform
// mbstowcs, wcstombs
// mblen, mbtowc, wctomb, strtod_l, strtof_l, strtold_l, a64l, l64a, ecvt, fcvt, gcvt, getsubopt
// rand_r, initstate, setstate, drand48, srand48, erand48, lrand48, mrand48
// nrand48, jrand48, seed48, lcong48
// atexit, exit, at_quick_exit, quick_exit, _Exit
// mkstemp, mkostemp, mkstemps, mkostemps, mkdtemp, mktemp
// Use a writable template ending in XXXXXX before any suffix.
// Prefer mkstemp for exclusive creation. Neither mktemp nor tmpnam reserves a name.
// realpath resolves existing virtual paths and follows symbolic links.
// No shell commands with system.
// Program-local environment, initially empty
//   getenv, secure_getenv, setenv, putenv, unsetenv
// clearenv

#include <malloc.h>
// malloc_usable_size
// Reports the requested size of a live allocation and zero for a null pointer.

#include <alloca.h>
// alloca

#include <assert.h>
// assert

#include <setjmp.h>
// setjmp, longjmp
// Jump only to a live frame in the same thread. The signal mask stays unchanged.
// In C++, never jump across a nontrivial destructor.

#include <errno.h>
// errno and error codes such as EINVAL, ERANGE, EBADF and ENOTDIR

// Program signals

#include <csignal>
// std::signal, std::raise, std::sig_atomic_t

#include <signal.h>
// signal, raise, sigaction, SIG_DFL, SIG_IGN, SIG_ERR
//   SIGHUP, SIGINT, SIGQUIT, SIGABRT, SIGUSR1, SIGUSR2, SIGALRM, SIGTERM
//   SIGKILL always ends the run. Registering it or an unsupported signal
//   with signal returns SIG_ERR and sets errno to EINVAL.
//   Invalid sigaction numbers or flags give -1 with EINVAL. Use flags
//   0 or SA_RESTART. Handler masks defer nested raises on this thread.
// sigemptyset, sigfillset, sigaddset, sigdelset, sigismember
// sigprocmask, pthread_sigmask, sigpending, sigwait
//   Each thread has its own mask. Block before creating children if you
//   want every thread to block a signal. sigwait consumes one pending bit.
//   An unblocked raise runs on the caller. Menu signals and alarms use
//   one worker. Sleeping in a handler delays the next external handler.
//   A handler cannot interrupt another thread's read. Use lock-free atomics.
//   In single-threaded builds, sigwait can only take a pending signal.
//   Try Examples > I/O > Catch a signal.

// Strings and character conversion

#include <string.h>
// strsignal
// memcpy, memmove, memset, memcmp, memchr, memrchr, memmem
// memset_explicit
// strnstr, strdupa
// Use strnstr(text, needle, limit) to bound the search in bytes.
// Use strdupa only for small strings. The copy lives on the caller's stack.
// strlen, strnlen, strcpy, strncpy, strlcpy, strcat, strncat, strlcat, strdup, strndup
// strcmp, strncmp, strcoll, strxfrm, strchr, strrchr, strstr, strcasestr, strpbrk
// strspn, strcspn, strtok, strtok_r, strsep, strerror
// explicit_bzero, memccpy, mempcpy, stpcpy, stpncpy, strchrnul, strverscmp
// strcoll_l, strxfrm_l, strerror_l, strerror_r

#include <strings.h>
// strcasecmp, strncasecmp, bcopy, bzero, bcmp, ffs
// ffsl, ffsll, index, rindex, strcasecmp_l, strncasecmp_l

#include <ctype.h>
// isalnum, isalpha, isblank, iscntrl, isdigit, isgraph, islower, isprint, ispunct
// isspace, isupper, isxdigit, tolower, toupper
// isascii, toascii, isalnum_l, isalpha_l, isblank_l, iscntrl_l, isdigit_l, isgraph_l
// islower_l, isprint_l, ispunct_l, isspace_l, isupper_l, isxdigit_l, tolower_l, toupper_l

#include <locale.h>
// setlocale, localeconv in the C locale
// newlocale, duplocale, uselocale, freelocale with the C locale

#include <langinfo.h>
// nl_langinfo(CODESET)
// nl_langinfo_l

#include <monetary.h>
// strfmon, strfmon_l with the C locale

#include <iconv.h>
// iconv_open, iconv, iconv_close for ASCII to UTF-8 conversion

#include <wchar.h>
// wcslen, wcscpy, wcscat, wcscmp, wcsncmp, wcschr, wcsstr, swprintf, wcstol, wcstod
// mbrtowc, wcrtomb, mbrlen, mbsinit, btowc, wctob in the C locale
// mbsnrtowcs, mbsrtowcs, wcsnrtombs, wcsrtombs, wmemchr, wmemcmp, wmemcpy, wmemmove, wmemset
// wcslcpy, wcslcat, wmempcpy
// Give wcslcpy and wcslcat the total capacity in wide characters.
// A result at least as large as the capacity means truncation.
// Use wmempcpy to copy a count of wide characters and get the end pointer.
// wcpcpy, wcpncpy, wcsncpy, wcsncat, wcsnlen, wcsdup, wcstok, wcspbrk, wcsrchr, wcswcs
// wcscspn, wcsspn, wcscasecmp, wcsncasecmp, wcscoll, wcsxfrm, wcwidth, wcswidth
// wcscasecmp_l, wcsncasecmp_l, wcscoll_l, wcsxfrm_l, wcsftime, wcsftime_l
// wcstof, wcstold, wcstoll, wcstoul, wcstoull, open_wmemstream, fwide, ungetwc
// fgetwc, fgetws, fputwc, fputws, getwc, getwchar, putwc, putwchar
// fgetwc_unlocked, fgetws_unlocked, fputwc_unlocked, fputws_unlocked
// getwc_unlocked, getwchar_unlocked, putwc_unlocked, putwchar_unlocked
// wprintf, wscanf, fwprintf, fwscanf, swscanf, vfwprintf, vfwscanf, vswprintf, vswscanf, vwprintf, vwscanf

#include <wctype.h>
// iswalnum, iswalpha, iswblank, iswcntrl, iswdigit, iswgraph, iswlower, iswprint
// iswpunct, iswspace, iswupper, iswxdigit, towlower, towupper, wctype, iswctype
// towctrans, wctrans, wctrans_l, towctrans_l, wctype_l, iswctype_l, towlower_l, towupper_l
// iswalnum_l, iswalpha_l, iswblank_l, iswcntrl_l, iswdigit_l, iswgraph_l, iswlower_l
// iswprint_l, iswpunct_l, iswspace_l, iswupper_l, iswxdigit_l

#include <uchar.h>
// mbrtoc16, c16rtomb, mbrtoc32, c32rtomb for ASCII round trips
// mbrtoc8, c8rtomb
// Use the C.UTF-8 locale for UTF-8 input and one mbstate_t per conversion stream.

#include <regex.h>
// regcomp, regexec, regerror, regfree

#include <fnmatch.h>
// fnmatch

// Numbers and object layout

#include <stddef.h>
// size_t, offsetof, NULL

#include <stdint.h>
// uint8_t, uint16_t, uint32_t, uint64_t, uintptr_t

#include <limits.h>
// INT_MAX is 2147483647 on wasm32.

#include <float.h>
// FLT_MAX

#include <inttypes.h>
// imaxabs, imaxdiv, strtoimax, strtoumax, PRIu32
// wcstoimax, wcstoumax

#include <stdckdint.h>
// ckd_add, ckd_sub, ckd_mul

#include <stdbit.h>
// stdc_leading_zeros, stdc_leading_ones, stdc_trailing_zeros, stdc_trailing_ones
// stdc_first_leading_zero, stdc_first_leading_one, stdc_first_trailing_zero, stdc_first_trailing_one
// stdc_count_zeros, stdc_count_ones, stdc_has_single_bit, stdc_bit_width, stdc_bit_floor, stdc_bit_ceil
// These macros accept the five standard unsigned integer types.
// Function suffixes are _uc, _us, _ui, _ul and _ull. No _BitInt dispatch.
// The native byte order is little endian (__STDC_ENDIAN_LITTLE__).

#include <math.h>
// Each function in this group also ran with its f and l suffixes.
//   acos, asin, atan, atan2, cos, sin, tan, acosh, asinh, atanh, cosh, sinh, tanh
//   exp, exp2, expm1, log, log10, log1p, log2, logb, ldexp, scalbn, scalbln
//   sqrt, cbrt, pow, hypot, fabs, fma, fmin, fmax, fdim, copysign, nextafter
//   ceil, floor, nearbyint, rint, round, trunc, fmod, remainder, erf, erfc, tgamma, lgamma
// Additional functions and classification macros
// roundeven, roundevenf, roundevenl, logp1, logp1f, logp1l
// fminimum, fminimumf, fminimuml, fmaximum, fmaximumf, fmaximuml
// fminimum_num, fminimum_numf, fminimum_numl, fmaximum_num, fmaximum_numf, fmaximum_numl
// The _num forms ignore one NaN. Two NaNs give NaN.
// nextup, nextupf, nextupl, nextdown, nextdownf, nextdownl
// iszero, issubnormal
//   exp10, frexp, modf, remquo, ilogb, lrint, llrint, lround, llround
// exp10f, exp10l, frexpf, frexpl, modff, modfl, remquof, remquol, ilogbf, ilogbl
// lrintf, lrintl, llrintf, llrintl, lroundf, lroundl, llroundf, llroundl
// nan, nanf, nanl, nexttoward, nexttowardf, nexttowardl, pow10, pow10f, pow10l
// lgamma_r, lgammaf_r, lgammal_r, sincos, sincosf, sincosl
// j0, j0f, j1, j1f, jn, jnf, y0, y0f, y1, y1f, yn, ynf
// drem, dremf, finite, finitef, scalb, scalbf, significand, significandf
//   isfinite, isinf, isnan, isnormal, signbit, fpclassify
// isgreater, isgreaterequal, isless, islessequal, islessgreater, isunordered


#include <fenv.h>
// fegetround, fesetround(FE_TONEAREST), fegetenv, fesetenv
// feclearexcept, fetestexcept with FE_ALL_EXCEPT equal to zero
// fegetexceptflag, fesetexceptflag, feholdexcept, feraiseexcept, feupdateenv
// These calls accept the empty mask. Floating-point exceptions are unavailable.

#include <search.h>
// lfind, lsearch, tsearch, tfind, tdelete
// twalk, tdestroy, hcreate, hsearch, hdestroy, hcreate_r, hsearch_r, hdestroy_r, insque, remque

// Virtual filesystem and local process information

#include <sys/types.h>
// off_t, ssize_t, mode_t

#include <fcntl.h>
// open, openat, creat, fcntl(fd, F_GETFL), posix_fadvise, posix_fallocate
// F_GETFL reads status flags. F_SETFL changes them for every duplicate.
// A second open has separate flags. Pipes accept O_NONBLOCK as a status flag.
// F_GETFD and F_SETFD manage the separate FD_CLOEXEC bit on each descriptor.
// F_DUPFD and F_DUPFD_CLOEXEC duplicate above or at a minimum descriptor.
// O_APPEND starts reads at offset zero. Each write appends at the current
//   end of the file, even after a seek. Reading an a+ stream starts at zero.
// Opening a directory for writing fails with EISDIR. Use O_RDONLY with O_DIRECTORY.
// A read-only file descriptor cannot resize a file. On such a descriptor
//   ftruncate sets errno to EINVAL and posix_fallocate returns EBADF.
// Use F_GETLK / F_SETLK / F_SETLKW for process-owned record locks.
// Closing any descriptor for the same file drops all process locks on it.
// F_OFD_GETLK / F_OFD_SETLK / F_OFD_SETLKW belong to an open description.
// Adjacent ranges with the same owner and type form one lock. A conflict
//   that would block in a single-threaded build returns EAGAIN.

#include <sys/file.h>
// flock
// LOCK_SH or LOCK_EX plus optional LOCK_NB. Release with LOCK_UN.
// Duplicates share this lock until the last close.

#include <unistd.h>
// alarm (seconds, threaded builds only)
// read, write, pread, pwrite, lseek, truncate, ftruncate, fsync, fdatasync, close, posix_close
// access, faccessat, getcwd, chdir, link, linkat, unlink, unlinkat, rmdir
// symlink, symlinkat, readlink, readlinkat
// getpid, getuid, geteuid, getgid, getegid, gethostid, getdtablesize
// Every thread sees virtual PID 42 and zero for user, group and host IDs.
// The descriptor limit is 4096, including slots already in use.
// gethostname, isatty, getpagesize, sysconf(_SC_NPROCESSORS_ONLN), sleep, usleep
// Both _SC_NPROCESSORS_ONLN and _SC_NPROCESSORS_CONF return the child worker limit.
// This excludes main and defaults to 8. Single-threaded builds report 1.
// swab, confstr(_CS_PATH), pathconf(_PC_NAME_MAX)
// fpathconf(_PC_NAME_MAX), _exit
// dup, dup2, pipe, pipe2
// Open, dup and pipe reuse the lowest free slots in a table of 4096.
// Exhaustion gives EMFILE. A failed pipe consumes no slots.
// Duplicates share offsets. Pipes hold 64 KiB. pipe2 accepts O_NONBLOCK and O_CLOEXEC.
// Check S_ISFIFO after fstat. Pipe seeks and allocation fail with ESPIPE.
// Changing a pipe's length with ftruncate fails with EINVAL.
// Writes up to 4096 bytes are atomic. Larger writes can be short.
// Nonblocking or single-threaded calls that would wait return EAGAIN.
// After the last reader closes, a write fails with EPIPE without SIGPIPE.
// No fork, exec or host process IDs. Links stay inside the virtual root.
// Path lookup follows at most 40 symbolic links.

#include <sys/uio.h>
// readv, writev, preadv, pwritev

#include <sys/stat.h>
// mkdir, mkdirat, stat, fstat, fstatat
// lstat, chmod, fchmod, fchmodat, futimens, utimensat
// umask
// Owner bits control opens and directory access. Open handles retain access.
// Hard links share contents, times and mode. No user or group database.

#include <sys/statvfs.h>
// statvfs, fstatvfs
// Virtual file contents have a separate 512 MiB quota.
// Open unlinked files count until closed. Browser memory may run out sooner.

#include <utime.h>
// utime

#include <dirent.h>
// opendir, fdopendir, dirfd, readdir, rewinddir, telldir, seekdir, closedir, scandir, alphasort
// getdents returns complete WASI dirent records padded to an 8-byte boundary.
// opendirat, fdclosedir, scandirat, versionsort

#include <glob.h>
// glob, globfree

#include <fts.h>
// fts_open, fts_read, fts_children, fts_set, fts_close with FTS_PHYSICAL | FTS_NOCHDIR

#include <ftw.h>
// nftw with FTW_PHYS

#include <libgen.h>
// basename, dirname

#include <getopt.h>
// getopt, getopt_long with a program-supplied argument array
// getopt_long_only

#include <sys/utsname.h>
// uname describes the virtual WASI environment.

// Time, random bytes and timer waits

#include <time.h>
// time, timespec_get(TIME_UTC), difftime, gmtime, gmtime_r, localtime, localtime_r
// timespec_getres(TIME_UTC)
// mktime, timegm, strftime, strptime, asctime, asctime_r, ctime, ctime_r
// strftime_l, getdate
// Set DATEMSK to a virtual file with one date format per line for getdate.
// clock_gettime, clock_getres, nanosleep, clock_nanosleep with CLOCK_MONOTONIC

#include <sys/time.h>
// gettimeofday, utimes, futimesat
// timeradd, timersub, timerclear, timerisset, timercmp
// These macros operate on timeval values. They do not schedule timers.

#include <sys/timeb.h>
// ftime

#include <sys/sysinfo.h>
// get_nprocs, get_nprocs_conf return the same CPU count as sysconf.
// Avoid get_phys_pages and get_avphys_pages. Both returned negative counts.

#include <sys/random.h>
// getentropy, getrandom
// All supported flags use the same WASI random source.

#include <poll.h>
// poll for input or output with an optional timeout
// A pipe reports POLLOUT with at least 4096 bytes free. Closing the
//   last reader adds POLLERR. Closing the last writer adds POLLHUP.
//   Once drained, the read end reports POLLHUP alone. POLLERR and
//   POLLHUP are reported even when events is zero. More than 4096
//   entries in one call gives EINVAL.

#include <sys/select.h>
// select, pselect for readable and writable descriptors or a timeout
// Use a null signal mask with pselect. Atomic mask changes are unavailable.
// FD_ZERO, FD_SET, FD_ISSET, FD_CLR
// FD_COPY

// Local address conversion and byte order

#include <netinet/in.h>
// in_addr, in6_addr, AF_INET, AF_INET6

#include <arpa/inet.h>
// inet_pton, inet_ntop, inet_aton, inet_addr, inet_ntoa, htons, ntohs, htonl, ntohl
// inet_network
// Avoid inet_lnaof, inet_netof and inet_makeaddr. Byte order was reversed for 127.0.0.1.

#include <endian.h>
// htobe16, htobe32, htobe64, be16toh, be32toh, be64toh
// htole16, htole32, htole64, le16toh, le32toh, le64toh

#include <byteswap.h>
// bswap_16, bswap_32, bswap_64

// Atomics, locks and worker threads

#include <stdatomic.h>
// atomic_load, atomic_store, atomic_exchange, atomic_compare_exchange_strong
// atomic_fetch_add, atomic_fetch_sub, atomic_fetch_or, atomic_fetch_and, atomic_fetch_xor
// atomic_load_explicit, atomic_store_explicit, atomic_fetch_add_explicit
// atomic_flag_test_and_set, atomic_flag_clear, atomic_thread_fence
// atomic_is_lock_free, atomic_signal_fence, atomic_compare_exchange_weak
// atomic_exchange_explicit, atomic_compare_exchange_strong_explicit, atomic_compare_exchange_weak_explicit
// atomic_fetch_sub_explicit, atomic_fetch_and_explicit, atomic_fetch_or_explicit, atomic_fetch_xor_explicit
// atomic_flag_test_and_set_explicit, atomic_flag_clear_explicit

#include <threads.h>
// thrd_current, thrd_equal, thrd_yield, thrd_sleep, call_once
// mtx_init, mtx_lock, mtx_trylock, mtx_unlock, mtx_destroy
// mtx_timedlock
// Use mtx_recursive to let the owner lock more than once in either build.
// Each successful acquisition needs its own unlock.
// cnd_init, cnd_signal, cnd_broadcast, cnd_destroy, tss_create, tss_set, tss_get, tss_delete
// Threaded builds only
//   thrd_create, thrd_join, thrd_detach, cnd_wait, cnd_timedwait
//   thrd_exit ends the calling thread. thrd_join receives its integer result.

#include <pthread.h>
// pthread_self, pthread_equal, pthread_once, pthread_getname_np, pthread_setname_np
// pthread_attr_init, pthread_attr_destroy, pthread_getattr_np, pthread_attr_getstack
// pthread_attr_getstacksize, pthread_attr_setstacksize
// pthread_attr_getdetachstate, pthread_attr_setdetachstate
// pthread_attr_getguardsize, pthread_attr_setguardsize
//   Guard size is 0. Setting it to 0 succeeds. Sizes 4096 and 65536 return EINVAL.
// pthread_getattr_default_np, pthread_setattr_default_np
// pthread_key_create, pthread_setspecific, pthread_getspecific, pthread_key_delete
// pthread_mutexattr_init, pthread_mutexattr_gettype, pthread_mutexattr_settype
// pthread_mutexattr_destroy, pthread_mutex_init, pthread_mutex_destroy
// pthread_mutex_lock, pthread_mutex_trylock, pthread_mutex_timedlock, pthread_mutex_unlock
// PTHREAD_MUTEX_RECURSIVE permits nested locks. For a held normal mutex,
//   pthread_mutex_trylock returns EBUSY. An owner locking an error-checking
//   mutex again gets EDEADLK. These rules apply in both build modes.
// pthread_cond_init, pthread_cond_signal, pthread_cond_broadcast, pthread_cond_destroy
// pthread_rwlock_init, pthread_rwlock_rdlock, pthread_rwlock_tryrdlock, pthread_rwlock_wrlock
// pthread_rwlock_trywrlock, pthread_rwlock_unlock, pthread_rwlock_destroy
// pthread_spin_init, pthread_spin_lock, pthread_spin_unlock, pthread_spin_destroy
// pthread_barrier_init, pthread_barrier_wait, pthread_barrier_destroy
// pthread_spin_trylock, pthread_rwlock_timedrdlock, pthread_rwlock_timedwrlock
// pthread_condattr_init, pthread_condattr_destroy, pthread_condattr_getpshared, pthread_condattr_setpshared
// pthread_mutexattr_getpshared, pthread_mutexattr_setpshared, pthread_mutexattr_getprotocol
// pthread_mutexattr_setprotocol, pthread_mutexattr_getrobust, pthread_mutexattr_setrobust
// pthread_barrierattr_init, pthread_barrierattr_destroy, pthread_barrierattr_getpshared, pthread_barrierattr_setpshared
// pthread_rwlockattr_init, pthread_rwlockattr_destroy, pthread_rwlockattr_getpshared, pthread_rwlockattr_setpshared
// Use process-private locks with the default protocol and robustness.
// pthread_condattr_setclock, pthread_condattr_getclock
// Use CLOCK_REALTIME or CLOCK_MONOTONIC when computing a deadline.
// Threaded builds only
//   pthread_create, pthread_join, pthread_cond_wait, pthread_cond_timedwait
//   pthread_timedjoin_np, pthread_tryjoin_np, pthread_detach
//   Use join for reliable cleanup. A detached stack may still be live at exit.
//   pthread_exit, pthread_cancel, pthread_testcancel
//   pthread_setcancelstate, pthread_setcanceltype, pthread_cleanup_push, pthread_cleanup_pop
//   Cancellation starts enabled and deferred. Sleep, stdin reads, sigwait,
//   condition waits, sem_wait and blocking joins can observe a request.
//   Use pthread_testcancel in compute loops. Mutex lock is not a cancellation point.
//   Cleanup handlers run last-in, first-out. Join receives PTHREAD_CANCELED.
//   Only PTHREAD_CANCEL_DEFERRED is supported. PTHREAD_CANCEL_ASYNCHRONOUS
//   is a compile error. Selecting it at runtime returns ENOTSUP.
//   Prefer std::jthread with a stop token. pthread_cancel and pthread_exit
//   can skip destructors of automatic C++ objects in this runtime.

#include <sched.h>
// sched_yield
// Gives the host a turn in threaded runs. No CPU affinity or priority controls.

// Clang defines _REENTRANT when the runner builds with -pthread. Both targets
// accept <semaphore.h>, but only the threaded runtime supplies these sem_*
// functions. Guard calls the same way. Defining the macro cannot enable threads.
#ifdef _REENTRANT
#include <semaphore.h>
// Unnamed semaphores shared within this program
//   sem_init, sem_post, sem_getvalue, sem_trywait, sem_wait, sem_destroy
//   sem_timedwait
#endif // _REENTRANT

// WebAssembly

#include <wasi/api.h>
// __wasi_random_get, __wasi_clock_time_get
// __wasi_args_sizes_get, __wasi_args_get, __wasi_environ_sizes_get, __wasi_environ_get
// __wasi_clock_res_get, __wasi_sched_yield, __wasi_fd_prestat_get, __wasi_fd_prestat_dir_name
// __wasi_fd_fdstat_get, __wasi_fd_fdstat_set_flags, __wasi_fd_advise
// __wasi_fd_allocate, __wasi_fd_filestat_get
// __wasi_fd_filestat_set_size, __wasi_fd_tell, __wasi_fd_seek, __wasi_fd_read, __wasi_fd_write
// __wasi_fd_pread, __wasi_fd_pwrite, __wasi_fd_readdir, __wasi_fd_sync, __wasi_fd_datasync
// __wasi_fd_close, __wasi_path_create_directory, __wasi_path_remove_directory
// __wasi_path_open, __wasi_path_filestat_get, __wasi_path_link, __wasi_path_rename
// __wasi_path_unlink_file, __wasi_path_symlink, __wasi_path_readlink
// __wasi_fd_filestat_set_times, __wasi_path_filestat_set_times

#include <wasm_simd128.h>
// Baseline SIMD128 is enabled throughout the program. No target attribute needed.
// Append a suffix to the prefix above it. For example, wasm_i32x4_add.
// wasm_v128_
//   load, load8_splat, load16_splat, load32_splat, load64_splat, load32_zero, load64_zero
//   load8_lane, load16_lane, load32_lane, load64_lane, store, store8_lane, store16_lane
//   store32_lane, store64_lane, not, and, or, xor, andnot, any_true, bitselect
// wasm_i16x8_
//   load8x8, make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt
//   le, ge, abs, neg, all_true, bitmask, shl, shr, add, add_sat, sub, sub_sat, mul, min
//   max, narrow_i32x4, extend_low_i8x16, extend_high_i8x16, extadd_pairwise_i8x16
//   extmul_low_i8x16, extmul_high_i8x16, q15mulr_sat, shuffle
// wasm_u16x8_
//   load8x8, make, const, const_splat, splat, extract_lane, replace_lane, lt, gt, le, ge
//   shr, add_sat, sub_sat, min, max, avgr, narrow_i32x4, extend_low_u8x16
//   extend_high_u8x16, extadd_pairwise_u8x16, extmul_low_u8x16, extmul_high_u8x16
// wasm_i32x4_
//   load16x4, make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt
//   le, ge, abs, neg, all_true, bitmask, shl, shr, add, sub, mul, min, max, dot_i16x8
//   trunc_sat_f32x4, trunc_sat_f64x2_zero, extend_low_i16x8, extend_high_i16x8
//   extadd_pairwise_i16x8, extmul_low_i16x8, extmul_high_i16x8, shuffle
// wasm_u32x4_
//   load16x4, make, const, const_splat, splat, extract_lane, replace_lane, lt, gt, le, ge
//   shr, min, max, trunc_sat_f32x4, trunc_sat_f64x2_zero, extend_low_u16x8
//   extend_high_u16x8, extadd_pairwise_u16x8, extmul_low_u16x8, extmul_high_u16x8
// wasm_i64x2_
//   load32x2, make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt
//   le, ge, abs, neg, all_true, bitmask, shl, shr, add, sub, mul, extend_low_i32x4
//   extend_high_i32x4, extmul_low_i32x4, extmul_high_i32x4, shuffle
// wasm_u64x2_
//   load32x2, make, const, const_splat, splat, extract_lane, replace_lane, shr
//   extend_low_u32x4, extend_high_u32x4, extmul_low_u32x4, extmul_high_u32x4
// wasm_i8x16_
//   make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt, le, ge
//   abs, neg, all_true, bitmask, popcnt, shl, shr, add, add_sat, sub, sub_sat, min, max
//   swizzle, narrow_i16x8, shuffle
// wasm_u8x16_
//   make, const, const_splat, splat, extract_lane, replace_lane, lt, gt, le, ge, shr
//   add_sat, sub_sat, min, max, avgr, narrow_i16x8
// wasm_f32x4_
//   make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt, le, ge
//   abs, neg, sqrt, ceil, floor, trunc, nearest, add, sub, mul, div, min, max, pmin, pmax
//   convert_i32x4, convert_u32x4, demote_f64x2_zero
// wasm_f64x2_
//   make, const, const_splat, splat, extract_lane, replace_lane, eq, ne, lt, gt, le, ge
//   abs, neg, sqrt, ceil, floor, trunc, nearest, add, sub, mul, div, min, max, pmin, pmax
//   convert_low_i32x4, convert_low_u32x4, promote_low_f32x4

#endif // PLAYGROUND_HEADERS_HPP

#ifdef PLAYGROUND_HEADERS_HPP
int main(void) { return 0; }
#endif
`,
);

examples.rs = {};
add(
  "rs",
  "Basics",
  "Hello, Rust",
  { output: /^Hello, Rust!\n$/ },
  'fn main() {\n    println!("Hello, Rust!");\n}',
);
add(
  "rs",
  "Basics",
  "Count words",
  { output: /^3\n$/ },
  'fn main() {\n    let line = "red green blue";\n    println!("{}", line.split_whitespace().count());\n}',
);

const samples = Object.fromEntries(
  Object.entries(examples).map(([language, items]) => [
    language,
    Object.fromEntries(
      Object.entries(items).map(([name, item]) => [name, item.source]),
    ),
  ]),
);
export { samples, examples, exampleGroups, safetySections };
