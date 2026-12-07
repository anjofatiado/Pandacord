//go:build windows

package main

import (
	"syscall"
	"unsafe"
)

// freeDiskSpaceBytes returns the free bytes available to the current user
// on the volume holding path, using GetDiskFreeSpaceExW from kernel32.
func freeDiskSpaceBytes(path string) (uint64, error) {
	kernel32 := syscall.NewLazyDLL("kernel32.dll")
	proc := kernel32.NewProc("GetDiskFreeSpaceExW")
	pathPtr, err := syscall.UTF16PtrFromString(path)
	if err != nil {
		return 0, err
	}
	var freeBytesAvailable uint64
	ret, _, callErr := proc.Call(
		uintptr(unsafe.Pointer(pathPtr)),
		uintptr(unsafe.Pointer(&freeBytesAvailable)),
		uintptr(0),
		uintptr(0),
	)
	if ret == 0 {
		if callErr != nil && callErr != syscall.Errno(0) {
			return 0, callErr
		}
		return 0, syscall.EINVAL
	}
	return freeBytesAvailable, nil
}
