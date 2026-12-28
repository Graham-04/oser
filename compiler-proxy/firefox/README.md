# Firefox Clang resource delivery

This regression case documents an older compiler build. The current Workshop
uses a bridge with the fix already included. The patch below is for reproducing
the fix on the affected build only.

Firefox 162.0.1 on macOS reproduced the error `Cannot read the clangResources response.` in the standalone build `27a99968-a12e-4f92-a0fb-f9ff66550672` and the Workshop build `55cc01b2-65d0-4f32-9182-2641b6d08529`.

The compiler download reaches 100% and the editor is ready. The failure occurs when the worker receives a reply to its Clang resource request. Calling `port.close()` immediately after posting the result can trigger `messageerror` on the receiving side in Firefox. The receiving worker already closes its port on both success and failure.

## Source change

In the directory containing the standalone `playground.js`, run `git apply --check firefox-clang.patch` followed by `git apply firefox-clang.patch`. If the bridge is generated, make the equivalent change in its source. Remove only the sender's finally block in `#provideClang(port)`. Leave the receiving worker's cleanup, threading, isolation headers and compression in place.

## Check the behavior

Serve `reproduce.html` on localhost. Enable COOP `same-origin` and COEP `require-corp` to include the shared buffer case. The test is self-contained. It does not download a compiler. In affected Firefox builds, ordinary bytes arrive in both columns. Compiled modules and shared bytes produce `messageerror` with immediate closure and `message` when the receiver closes after delivery.

For a full regression check, load the editor in a clean Firefox profile. Run the default C program, request formatting, run C++, Zig and a program with a pthread, then return to C. All should succeed with threads enabled.
