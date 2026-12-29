// SPDX-License-Identifier: GPL-3.0-only
//
// Opens the plugin's window on a Mac, in a window that isn't shown, and looks at what it draws.
#import <Cocoa/Cocoa.h>
#import <QuartzCore/QuartzCore.h>

#include <cstdint>
#include <set>
#include <vector>

#include "pluginterfaces/gui/iplugview.h"

/// How many colors the window draws, or -1 when it can't be opened. An empty one has a single color.
int colorsInWindow(Steinberg::IPlugView* view)
{
    @autoreleasepool {
        [NSApplication sharedApplication];
        Steinberg::ViewRect size;
        view->getSize(&size);
        const NSRect frame = NSMakeRect(0, 0, size.getWidth(), size.getHeight());
        NSWindow* window = [[NSWindow alloc] initWithContentRect:frame
                                                       styleMask:NSWindowStyleMaskTitled
                                                         backing:NSBackingStoreBuffered
                                                           defer:NO];
        window.contentView.wantsLayer = YES;
        if (view->attached((__bridge void*)window.contentView, Steinberg::kPlatformTypeNSView) != Steinberg::kResultOk) return -1;
        // Its timer fills in the part and the voice.
        [[NSRunLoop currentRunLoop] runUntilDate:[NSDate dateWithTimeIntervalSinceNow:1]];
        [window displayIfNeeded];
        [CATransaction flush];

        const size_t width = size_t(size.getWidth()), height = size_t(size.getHeight());
        std::vector<uint32_t> pixels(width * height);
        CGColorSpaceRef space = CGColorSpaceCreateDeviceRGB();
        CGContextRef context = CGBitmapContextCreate(pixels.data(), width, height, 8, width * 4, space,
                                                     kCGImageAlphaPremultipliedLast);
        [window.contentView.layer renderInContext:context];
        CGContextRelease(context);
        CGColorSpaceRelease(space);
        view->removed();
        return int(std::set<uint32_t>(pixels.begin(), pixels.end()).size());
    }
}
