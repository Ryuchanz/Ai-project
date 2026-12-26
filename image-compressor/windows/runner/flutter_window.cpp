#include "flutter_window.h"

#include <shellapi.h>
#include <shobjidl.h>
#include <wrl/client.h>

#include <optional>
#include <string>
#include <vector>

#include "flutter/generated_plugin_registrant.h"

using Microsoft::WRL::ComPtr;

namespace {

std::string WideToUtf8(const std::wstring& wide) {
  if (wide.empty()) return "";
  int size = WideCharToMultiByte(
      CP_UTF8, 0, wide.c_str(), static_cast<int>(wide.size()),
      nullptr, 0, nullptr, nullptr);
  if (size <= 0) return "";
  std::string out(static_cast<size_t>(size), '\0');
  WideCharToMultiByte(
      CP_UTF8, 0, wide.c_str(), static_cast<int>(wide.size()),
      out.data(), size, nullptr, nullptr);
  return out;
}

std::vector<std::string> PickImageFilesWin32(HWND owner) {
  std::vector<std::string> paths;
  ComPtr<IFileOpenDialog> dialog;
  HRESULT hr = CoCreateInstance(
      CLSID_FileOpenDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dialog));
  if (FAILED(hr)) return paths;

  DWORD options = 0;
  if (SUCCEEDED(dialog->GetOptions(&options))) {
    dialog->SetOptions(options | FOS_ALLOWMULTISELECT | FOS_FILEMUSTEXIST |
                       FOS_FORCEFILESYSTEM);
  }

  static const COMDLG_FILTERSPEC kFilters[] = {
      {L"Supported Images (*.jpg;*.jpeg;*.png;*.webp;*.heic;*.heif)",
       L"*.jpg;*.jpeg;*.png;*.webp;*.heic;*.heif"},
      {L"All Files (*.*)", L"*.*"},
  };
  dialog->SetFileTypes(ARRAYSIZE(kFilters), kFilters);
  dialog->SetFileTypeIndex(1);

  if (SUCCEEDED(dialog->Show(owner))) {
    ComPtr<IShellItemArray> items;
    if (SUCCEEDED(dialog->GetResults(&items))) {
      DWORD count = 0;
      if (SUCCEEDED(items->GetCount(&count))) {
        for (DWORD i = 0; i < count; ++i) {
          ComPtr<IShellItem> item;
          if (SUCCEEDED(items->GetItemAt(i, &item))) {
            PWSTR file_path = nullptr;
            if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &file_path)) &&
                file_path != nullptr) {
              paths.push_back(WideToUtf8(file_path));
              CoTaskMemFree(file_path);
            }
          }
        }
      }
    }
  }
  return paths;
}

std::optional<std::string> PickDirectoryWin32(HWND owner) {
  ComPtr<IFileOpenDialog> dialog;
  HRESULT hr = CoCreateInstance(
      CLSID_FileOpenDialog, nullptr, CLSCTX_ALL, IID_PPV_ARGS(&dialog));
  if (FAILED(hr)) return std::nullopt;

  DWORD options = 0;
  if (SUCCEEDED(dialog->GetOptions(&options))) {
    dialog->SetOptions(options | FOS_PICKFOLDERS | FOS_PATHMUSTEXIST |
                       FOS_FORCEFILESYSTEM);
  }

  if (SUCCEEDED(dialog->Show(owner))) {
    ComPtr<IShellItem> item;
    if (SUCCEEDED(dialog->GetResult(&item))) {
      PWSTR dir_path = nullptr;
      if (SUCCEEDED(item->GetDisplayName(SIGDN_FILESYSPATH, &dir_path)) &&
          dir_path != nullptr) {
        std::string result = WideToUtf8(dir_path);
        CoTaskMemFree(dir_path);
        return result;
      }
    }
  }
  return std::nullopt;
}

}  // namespace

FlutterWindow::FlutterWindow(const flutter::DartProject& project)
    : project_(project) {}

FlutterWindow::~FlutterWindow() {}

bool FlutterWindow::OnCreate() {
  if (!Win32Window::OnCreate()) {
    return false;
  }

  RECT frame = GetClientArea();

  flutter_controller_ = std::make_unique<flutter::FlutterViewController>(
      frame.right - frame.left, frame.bottom - frame.top, project_);
  if (!flutter_controller_->engine() || !flutter_controller_->view()) {
    return false;
  }
  RegisterPlugins(flutter_controller_->engine());
  SetupPlatformChannel();
  SetChildContent(flutter_controller_->view()->GetNativeWindow());

  // Enable native Win32 Drag & Drop on this window
  DragAcceptFiles(GetHandle(), TRUE);

  flutter_controller_->engine()->SetNextFrameCallback([&]() {
    this->Show();
  });

  flutter_controller_->ForceRedraw();

  return true;
}

void FlutterWindow::SetupPlatformChannel() {
  platform_channel_ =
      std::make_unique<flutter::MethodChannel<flutter::EncodableValue>>(
          flutter_controller_->engine()->messenger(),
          "com.cook45.imagecompressor/platform",
          &flutter::StandardMethodCodec::GetInstance());

  platform_channel_->SetMethodCallHandler(
      [this](const flutter::MethodCall<flutter::EncodableValue>& call,
             std::unique_ptr<flutter::MethodResult<flutter::EncodableValue>>
                 result) {
        if (call.method_name() == "pickImages") {
          auto paths = PickImageFilesWin32(GetHandle());
          flutter::EncodableList list;
          list.reserve(paths.size());
          for (const auto& p : paths) {
            list.emplace_back(p);
          }
          result->Success(flutter::EncodableValue(list));
        } else if (call.method_name() == "pickDirectory") {
          auto dir = PickDirectoryWin32(GetHandle());
          if (dir.has_value()) {
            result->Success(flutter::EncodableValue(dir.value()));
          } else {
            result->Success();
          }
        } else if (call.method_name() == "openFolder") {
          if (const auto* args =
                  std::get_if<flutter::EncodableMap>(call.arguments())) {
            auto it = args->find(flutter::EncodableValue("path"));
            if (it != args->end()) {
              if (const auto* path_str =
                      std::get_if<std::string>(&it->second)) {
                int wlen = MultiByteToWideChar(
                    CP_UTF8, 0, path_str->c_str(), -1, nullptr, 0);
                if (wlen > 0) {
                  std::wstring wpath(static_cast<size_t>(wlen), L'\0');
                  MultiByteToWideChar(
                      CP_UTF8, 0, path_str->c_str(), -1, wpath.data(), wlen);
                  ShellExecuteW(
                      GetHandle(), L"open", wpath.c_str(), nullptr, nullptr,
                      SW_SHOWNORMAL);
                }
              }
            }
          }
          result->Success(flutter::EncodableValue(true));
        } else {
          result->NotImplemented();
        }
      });
}

void FlutterWindow::OnDestroy() {
  platform_channel_ = nullptr;
  if (flutter_controller_) {
    flutter_controller_ = nullptr;
  }

  Win32Window::OnDestroy();
}

LRESULT
FlutterWindow::MessageHandler(HWND hwnd, UINT const message,
                              WPARAM const wparam,
                              LPARAM const lparam) noexcept {
  if (message == WM_DROPFILES && platform_channel_) {
    HDROP hdrop = reinterpret_cast<HDROP>(wparam);
    UINT count = DragQueryFileW(hdrop, 0xFFFFFFFF, nullptr, 0);
    flutter::EncodableList dropped;
    dropped.reserve(count);
    for (UINT i = 0; i < count; ++i) {
      UINT len = DragQueryFileW(hdrop, i, nullptr, 0);
      if (len > 0) {
        std::wstring buf(static_cast<size_t>(len) + 1, L'\0');
        DragQueryFileW(hdrop, i, buf.data(), len + 1);
        buf.resize(len);
        dropped.emplace_back(WideToUtf8(buf));
      }
    }
    DragFinish(hdrop);
    platform_channel_->InvokeMethod(
        "onFilesDropped",
        std::make_unique<flutter::EncodableValue>(dropped));
    return 0;
  }

  if (flutter_controller_) {
    std::optional<LRESULT> result =
        flutter_controller_->HandleTopLevelWindowProc(hwnd, message, wparam,
                                                      lparam);
    if (result) {
      return *result;
    }
  }

  switch (message) {
    case WM_FONTCHANGE:
      flutter_controller_->engine()->ReloadSystemFonts();
      break;
  }

  return Win32Window::MessageHandler(hwnd, message, wparam, lparam);
}
